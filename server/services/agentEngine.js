
import { getLanguageModel } from "../config/aiProvider.js";

import {
    FILE_INTENT_REGEX,
    MAX_TASK_STEPS,
    activeTaskControllers,
    buildSynthesisPrompt,
    buildSystemPrompt,
    collectToolFindings,
    getToolProgressLabel,
    resolveTaskAbortError,
    withTaskController
} from "../data/assets.js";

import { buildBotTools } from  "./toolRegistry.js";

import { Bot } from "../models/Bot.models.js";
import { Task } from "../models/Task.models.js";
import { User } from "../models/user.models.js";

import { generateText, stepCountIs } from "ai";


// ============================================
// 1. TASK LOGGING
// ============================================

// Add an item to a task array and keep only latest items
async function pushLatestTaskField(task, field, entry, limit) {

    if (!Array.isArray(task[field])) {
        task[field] = [];
    }

    // Update local task object
    task[field].push(entry);

    if (task[field].length > limit) {
        task[field] = task[field].slice(-limit);
    }

    // Update MongoDB
    await Task.updateOne(
        { _id: task._id },
        {
            $push: {
                [field]: {
                    $each: [entry],
                    $slice: -limit
                }
            }
        }
    );
}


// Add an execution log entry
function appendTaskLog(task, logEntry) {

    return pushLatestTaskField(
        task,
        "executionLogs",
        {
            timestamp: new Date(),
            type: logEntry.type || "info",
            toolName: logEntry.toolName || "",
            message: String(logEntry.message || "").slice(0, 1000),
            details: String(logEntry.details || "").slice(0, 4000)
        },
        100
    );
}


// Save browser activity
function logBrowserActivity(task, activity) {

    return pushLatestTaskField(
        task,
        "browserActivity",
        {
            timestamp: new Date(),
            ...activity
        },
        60
    );
}


// ============================================
// 2. TASK FAILURE HANDLING
// ============================================

async function failTask(task, errorMsg, status = "failed") {

    const completedAt = new Date();

    const durationMs = task.startedAt
        ? completedAt.getTime() - new Date(task.startedAt).getTime()
        : 0;

    const safeErrorMessage = String(
        errorMsg || "An unexpected error occurred"
    );

    Object.assign(task, {
        status,
        error: safeErrorMessage,
        completedAt,
        durationMs
    });

    await Task.updateOne(
        { _id: task._id },
        {
            $set: {
                status,
                error: safeErrorMessage,
                completedAt,
                durationMs
            }
        }
    );

    await appendTaskLog(task, {
        type: status,
        message: safeErrorMessage
    });
}


// ============================================
// 3. FINAL OUTPUT GENERATION
// ============================================

async function finalizeOutput({
    model,
    systemPrompt,
    userPromptContent,
    result,
    toolActivity,
    tools,
    signal,
    onStepLog
}) {

    let finalContent = result.text || "";

    const wantsFile = FILE_INTENT_REGEX.test(userPromptContent);

    // If AI has no final text but tools gathered information,
    // ask AI to synthesize the findings.
    if (!finalContent && toolActivity.length > 0) {

        try {

            await onStepLog?.({
                type: "planning",
                message: "Synthesizing findings and formulating response"
            });

            const findingText = collectToolFindings(result.steps)
                .slice(-8)
                .join("\n\n")
                .slice(0, 14000);

            const synthesisPrompt = buildSynthesisPrompt(
                userPromptContent,
                findingText
            );

            const synthesisTools =
                wantsFile && tools.generate_report
                    ? {
                        generate_report: tools.generate_report
                    }
                    : undefined;

            const synthesisResult = await generateText({

                model,

                system: systemPrompt || undefined,

                messages: [
                    {
                        role: "user",
                        content: synthesisPrompt
                    }
                ],

                tools: synthesisTools,

                stopWhen: stepCountIs(
                    synthesisTools ? 2 : 1
                ),

                temperature: 0.4,

                abortSignal: signal
            });

            if (synthesisResult.text) {
                finalContent = synthesisResult.text;
            }

        } catch (error) {

            console.error(
                "[AgentEngine] Final synthesis error:",
                error.message
            );
        }
    }


    // Fallback if AI returned empty or very short content
    if (
        (
            !finalContent ||
            finalContent === "Task completed" ||
            finalContent.trim().length < 30
        ) &&
        toolActivity.length > 0
    ) {

        const rawFindings = collectToolFindings(
            result.steps,
            1200
        ).slice(-6);

        if (rawFindings.length > 0) {

            finalContent = `## Research Summary

Based on ${toolActivity.length} tool executions during this task, here are the findings:

${rawFindings.join("\n\n")}`;
        }
    }

    return finalContent || "Task completed.";
}


// ============================================
// 4. UNIFIED AI AGENT LOOP
// ============================================

async function runUnifiedAgentLoop({
    user,
    bot,
    systemPrompt = "",
    message,
    signal,
    taskId = null,
    maxSteps = 20,
    onStepLog,
    onBrowserActivity
}) {

    const model = getLanguageModel();

    const generatedFiles = [];

    const toolActivity = [];

    // Context shared with all AI tools
    const ctx = {
        user,
        bot,
        taskId,
        signal,
        browserSession: null,
        browserSessionPromise: null,
        generatedFiles,
        onBrowserActivity
    };

    // Register available AI tools
    const tools = buildBotTools(ctx);

    try {

        await onStepLog?.({
            type: "planning",
            message: "Analyzing task instructions and tools"
        });


        // Execute AI agent
        const result = await generateText({

            model,

            system: systemPrompt || undefined,

            messages: message,

            tools,

            temperature: 0.4,

            stopWhen: stepCountIs(maxSteps),

            abortSignal: signal,


            // Called after each AI step
            onStepFinish: async ({
                text,
                toolCalls,
                toolResults
            }) => {

                if (toolCalls?.length) {

                    const resultsById = Object.fromEntries(
                        (toolResults || []).map((r) => [
                            r.toolCallId,
                            r
                        ])
                    );


                    for (const tc of toolCalls) {

                        const callArgs =
                            tc.input ?? tc.args ?? {};

                        const progressMsg = getToolProgressLabel(
                            tc.toolName,
                            callArgs
                        );

                        const tr = resultsById[tc.toolCallId];


                        const errStr = tr?.isError
                            ? String(tr.output || "Tool failed")
                            : tr?.output?.error
                                ? String(tr.output.error)
                                : "";


                        await onStepLog?.({

                            type: errStr
                                ? "tool_error"
                                : tc.toolName === "generate_report"
                                    ? "generating_report"
                                    : "tool_completed",

                            toolName: tc.toolName,

                            message: errStr
                                ? `${progressMsg} - Failed: ${errStr.slice(0, 200)}`
                                : progressMsg,

                            details: JSON.stringify(
                                callArgs
                            ).slice(0, 1000)
                        });


                        toolActivity.push({
                            toolName: tc.toolName,
                            summary: progressMsg
                        });
                    }

                } else if (text) {

                    await onStepLog?.({
                        type: "planning",
                        message: "Formulating final output"
                    });
                }
            }
        });


        // Extract the user's latest message
        const lastMessage = message[message.length - 1];

        const userPromptContent =
            typeof lastMessage?.content === "string"
                ? lastMessage.content
                : JSON.stringify(lastMessage?.content || "");


        // Generate final response
        const finalContent = await finalizeOutput({

            model,

            systemPrompt,

            userPromptContent,

            result,

            toolActivity,

            tools,

            signal,

            onStepLog
        });


        return {
            status: "completed",
            finalContent,
            generatedFiles,
            toolActivity
        };

    } finally {

        // Close browser session after task finishes
        const session =
            ctx.browserSession ||
            (await ctx.browserSessionPromise?.catch(() => null));

        await session?.close();
    }
}


// ============================================
// 5. COMPLETE TASK
// ============================================

async function completeTask(task, result) {

    if (!Array.isArray(task.generatedFiles)) {
        task.generatedFiles = [];
    }

    if (result.generatedFiles?.length) {
        task.generatedFiles.push(...result.generatedFiles);
    }

    const completedAt = new Date();

    const durationMs = task.startedAt
        ? completedAt.getTime() - new Date(task.startedAt).getTime()
        : 0;


    Object.assign(task, {
        status: "completed",
        finalResult: result.finalContent,
        completedAt,
        durationMs
    });


    await Task.updateOne(
        { _id: task._id },
        {
            $set: {
                status: "completed",
                finalResult: result.finalContent,
                completedAt,
                durationMs,
                generatedFiles: task.generatedFiles
            }
        }
    );


    await appendTaskLog(task, {
        type: "completed",
        message: "Task completed successfully"
    });
}


// ============================================
// 6. BACKGROUND TASK EXECUTION
// ============================================

export async function startTaskExecution(taskId, userId) {

    // Prevent duplicate execution
    const controllerKey =
        `${String(userId)}: ${String(taskId)}`;

    if (activeTaskControllers.has(controllerKey)) {
        return;
    }


    await withTaskController(
        userId,
        taskId,
        async (controller) => {

            try {

                // Find task
                const task = await Task.findOne({
                    _id: taskId,
                    userId
                });

                if (!task) {
                    return;
                }


                // Load bot and user
                const [bot, user] = await Promise.all([

                    Bot.findOne({
                        _id: task.botId,
                        userId
                    }),

                    User.findById(userId)
                ]);


                if (!bot || !user) {

                    await failTask(
                        task,
                        "Assigned bot or user not found"
                    );

                    return;
                }


                // Mark task as running
                Object.assign(task, {
                    status: "running",
                    startedAt: new Date(),
                    error: ""
                });

                await task.save();


                await appendTaskLog(task, {
                    type: "understanding",
                    message: "Understanding task and loading bot context"
                });


                // Build system prompt
                const systemPrompt = buildSystemPrompt({
                    bot
                });


                // Run AI agent
                const result = await runUnifiedAgentLoop({

                    user,

                    bot,

                    systemPrompt,

                    message: [
                        {
                            role: "user",
                            content: `Task Title: ${task.title}

Instructions:
${task.description}`
                        }
                    ],

                    signal: controller.signal,

                    taskId: task._id,

                    maxSteps: MAX_TASK_STEPS,

                    onStepLog: (log) =>
                        appendTaskLog(task, log),

                    onBrowserActivity: (activity) =>
                        logBrowserActivity(task, activity)
                });


                // Save completed result
                await completeTask(task, result);

            } catch (error) {

                console.error(
                    "[AgentEngine] Task execution error:",
                    error
                );


                const task = await Task.findOne({
                    _id: taskId,
                    userId
                }).catch(() => null);


                if (!task) {
                    return;
                }


                const abortResult = resolveTaskAbortError(
                    controller.signal,
                    error
                );


                await failTask(
                    task,
                    abortResult.errorMessage || error.message || "Task failed",
                    abortResult.status || "failed"
                );
            }
        }
    );
}


// ============================================
// 7. AI CHAT REPLY
// ============================================

export async function runAIChat({
    user,
    bot,
    chatSession,
    userMessage
}) {

    // Get recent conversation history
    const history = (chatSession.message || [])
        .slice(-10)
        .map((m) => ({
            role: m.role,
            content: m.content
        }));


    // Add current user message
    history.push({
        role: "user",
        content: userMessage
    });


    // Build bot system prompt
    const systemPrompt = await buildSystemPrompt({
        bot
    });


    // Run AI agent
    const result = await runUnifiedAgentLoop({

        user,

        bot,

        systemPrompt,

        message: history,

        maxSteps: 10
    });


    return {
        content: result.finalContent,

        toolCalls: result.toolActivity || [],

        generatedFiles: result.generatedFiles || []
    };
}
