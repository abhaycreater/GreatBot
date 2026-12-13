
import {
    buildRequestBody,
    formatReportContent,
    sanitizeHttpHeaders,
    validateUrl,
    truncateText,
} from "../data/assets.js";

import axios from "axios";
import { savePrivateFile } from "./storageServices.js";
import {
    browserExtractText,
    browserNavigate,
    createBrowserSession,
    performBrowserSearch,
} from "./browserServices.js";

import { tool, generateImage } from "ai";
import { getImageModel } from "../config/aiProvider.js";
import { z } from "zod";
import dns from "node:dns/promises";
import net from "node:net";

// ========================================
// 1. Browser Tool Queue
// ========================================

function runBrowserTool(ctx, action, fn) {
    const run = async () => {
        try {
            if (!ctx.browserSessionPromise) {
                ctx.browserSessionPromise = createBrowserSession()
                    .then((session) => {
                        ctx.browserSession = session;
                        return session;
                    })
                    .catch((err) => {
                        ctx.browserSessionPromise = null;
                        throw err;
                    });
            }

            const session = await ctx.browserSessionPromise;
            const result = await fn(session);

            await ctx.onBrowserActivity?.({
                action,
                url: result.url || session.page.url(),
            });

            return result;

        } catch (error) {
            return {
                error: error.message || "Browser tool failed",
            };
        }
    };

    const next = (ctx.browserQueue || Promise.resolve())
        .then(run, run);

    ctx.browserQueue = next;

    return next;
}

// ========================================
// 2. Block Private IP Addresses
// ========================================

const blocked = new net.BlockList();

for (const [net_, prefix] of [
    ["10.0.0.0", 8],
    ["127.0.0.0", 8],
    ["169.254.0.0", 16],
    ["172.16.0.0", 12],
    ["192.168.0.0", 16],
    ["0.0.0.0", 8],
    ["100.64.0.0", 10],
]) {
    blocked.addSubnet(net_, prefix, "ipv4");
}

blocked.addSubnet("::1", 128, "ipv6");
blocked.addSubnet("fc00::", 7, "ipv6");
blocked.addSubnet("fe80::", 10, "ipv6");

// ========================================
// 3. Validate Public Host
// ========================================

async function assertPublicHost(hostname) {
    const host = hostname.replace(/^\[|\]$/g, "");

    const addrs = net.isIP(host)
        ? [{ address: host }]
        : await dns.lookup(host, { all: true });

    if (!addrs.length) {
        throw new Error("Unable to resolve hostname.");
    }

    for (const { address } of addrs) {
        if (
            blocked.check(
                address,
                net.isIPv6(address) ? "ipv6" : "ipv4"
            )
        ) {
            throw new Error(
                "Access to internal address is blocked."
            );
        }
    }
}

// ========================================
// 4. HTTP Request Timeout
// ========================================

const TOOL_TIMEOUT_MS = 20000;

// ========================================
// 5. Execute HTTP Request
// ========================================

async function executeHttpRequest(args, ctx) {
    const method = String(args?.method || "GET").toUpperCase();

    if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(method)) {
        throw new Error(`Unsupported HTTP method: ${method}`);
    }

    // Validate URL
    const targetUrl = new URL(validateUrl(args.url));

    // Check whether the host is public
    await assertPublicHost(targetUrl.hostname);

    // Add query parameters
    if (args.queryParams && typeof args.queryParams === "object") {
        for (const [key, value] of Object.entries(args.queryParams)) {
            if (value !== undefined && value !== null) {
                targetUrl.searchParams.set(String(key), String(value));
            }
        }
    }

    // Remove sensitive or unsafe headers
    const headers = sanitizeHttpHeaders(args.headers);

    // Prepare request body
    const bodyStr = buildRequestBody(method, args.body, headers);

    // Create abort controller
    const controller = new AbortController();

    const timeoutId = setTimeout(() => {
        controller.abort();
    }, TOOL_TIMEOUT_MS);

    const abortHandler = () => controller.abort();

    if (ctx.signal?.aborted) {
        controller.abort();
    } else {
        ctx.signal?.addEventListener("abort", abortHandler, {
            once: true,
        });
    }

    try {
        const response = await axios({
            method,
            url: targetUrl.toString(),
            headers,
            data: bodyStr,

            // Prevent automatic redirects
            maxRedirects: 0,

            // Return all HTTP status codes
            validateStatus: () => true,

            responseType: "text",
            transformResponse: [(data) => data],

            // Abort support
            signal: controller.signal,

            // Maximum response size
            maxContentLength: 5 * 1024 * 1024,
        });

        const data = truncateText(response.data || "", 12000);

        return {
            status: response.status,
            statusText: response.statusText,
            url: targetUrl.toString(),
            data,
        };

    } finally {
        clearTimeout(timeoutId);

        ctx.signal?.removeEventListener("abort", abortHandler);
    }
}

// ========================================
// 6. Generate Image
// ========================================

async function executeGenerateImage(
    { prompt, filename, aspectRatio },
    ctx
) {
    const { image } = await generateImage({
        model: getImageModel(),
        prompt,
        ...(aspectRatio ? { aspectRatio } : {}),
        abortSignal: ctx.signal,
    });

    const mimeType = image.mediaType || "image/png";

    const ext = mimeType.split("/")[1]
        ?.replace("jpeg", "jpg") || "png";

    const fileRecord = await savePrivateFile({
        userId: ctx.user._id,
        taskId: ctx.taskId || null,
        botId: ctx.bot._id,
        originalName: filename || `image-${Date.now()}.${ext}`,
        format: ext,
        buffer: Buffer.from(image.uint8Array),
        mimeType,
    });

    const fileRef = {
        fileId: fileRecord._id,
        name: fileRecord.originalName,
        format: fileRecord.format,
        size: fileRecord.size,
    };

    ctx.generatedFiles.push(fileRef);

    return fileRef;
}

// ========================================
// 7. Generate Report
// ========================================

export async function executeGenerateReport(
    { filename, format, content },
    ctx
) {
    const { rawFormat, textContent } = formatReportContent(
        filename,
        format,
        content
    );

    const buffer = Buffer.from(textContent, "utf8");

    const fileRecord = await savePrivateFile({
        userId: ctx.user._id,
        taskId: ctx.taskId || null,
        botId: ctx.bot._id,
        originalName: filename,
        format: rawFormat,
        buffer,
        mimeType: "text/plain",
    });

    const fileRef = {
        fileId: fileRecord._id,
        name: fileRecord.originalName,
        format: fileRecord.format,
        size: fileRecord.size,
    };

    ctx.generatedFiles.push(fileRef);

    return fileRef;
}

// ========================================
// 8. Build Bot Tools
// ========================================

export function buildBotTools(ctx) {
    const tools = {};
    const enabled = ctx.bot?.enabledTools || {};

    // ------------------------------------
    // 1. Web Search
    // ------------------------------------

    if (enabled.webSearch) {
        const curYear = new Date().getFullYear();

        tools.web_search = tool({
            description: `Search the web for up-to-date information using Browserbase. For current information, target the current year (${curYear}). Returns titles, snippets, and source URLs.`,

            inputSchema: z.object({
                query: z.string().describe("The search query."),

                maxResults: z.number()
                    .int()
                    .min(1)
                    .max(10)
                    .default(5)
                    .describe("Number of results to return (1-10)."),
            }),

            execute: async ({ query, maxResults }) => {
                return performBrowserSearch({
                    query,
                    maxResult: maxResults,
                });
            },
        });
    }

    // ------------------------------------
    // 2. Browser Automation
    // ------------------------------------

    if (enabled.browserAutomation) {

        // Browser Navigate
        tools.browser_navigate = tool({
            description: "Open a website using Browserbase cloud browser and return its title, text, and discovered links.",

            inputSchema: z.object({
                url: z.string().describe("Full HTTP or HTTPS URL."),
            }),

            execute: ({ url }) =>
                runBrowserTool(
                    ctx,
                    "navigate",
                    (s) => browserNavigate(s, url)
                ),
        });

        // Browser Extract Text
        tools.browser_extract_text = tool({
            description: "Extract readable text and links from the currently open browser page.",

            inputSchema: z.object({}),

            execute: () =>
                runBrowserTool(
                    ctx,
                    "extract_text",
                    async (s) => {
                        const res = await browserExtractText(s);

                        return {
                            ...res,
                            collectedUrls: (res.links || []).map(
                                (l) => l.href
                            ),
                        };
                    }
                ),
        });
    }

    // ------------------------------------
    // 3. HTTP API Requests
    // ------------------------------------

    if (enabled.apiRequests) {

        tools.http_request = tool({
            description: "Execute an HTTP API request using GET, POST, PUT, PATCH, or DELETE.",

            inputSchema: z.object({
                method: z.enum([
                    "GET",
                    "POST",
                    "PUT",
                    "PATCH",
                    "DELETE",
                ]).default("GET"),

                url: z.string().describe("Target public HTTP or HTTPS URL."),

                headers: z.object({})
                    .passthrough()
                    .optional(),

                queryParams: z.object({})
                    .passthrough()
                    .optional(),

                body: z.any().optional(),
            }),

            execute: (args) =>
                executeHttpRequest(args, ctx),
        });
    }

    // ------------------------------------
    // 4. Report Generation
    // ------------------------------------

    if (enabled.reportGeneration) {

        tools.generate_report = tool({
            description: "Generate a downloadable report or file and save it in MongoDB.",

            inputSchema: z.object({
                filename: z.string().describe("Filename with extension."),

                format: z.string().optional(),

                content: z.string().describe("Full file content."),
            }),

            execute: async ({ filename, format, content }) => {
                return executeGenerateReport(
                    { filename, format, content },
                    ctx
                );
            },
        });
    }

    // ------------------------------------
    // 5. Image Generation
    // ------------------------------------

    if (enabled.imageGeneration) {

        tools.generate_image = tool({
            description: "Generate an image using an AI image model and save it in MongoDB.",

            inputSchema: z.object({
                prompt: z.string().describe("Detailed image description."),

                filename: z.string().optional(),

                aspectRatio: z.enum([
                    "1:1",
                    "16:9",
                    "9:16",
                    "4:3",
                    "3:4",
                ]).optional(),
            }),

            execute: async ({ prompt, filename, aspectRatio }) => {
                return executeGenerateImage(
                    { prompt, filename, aspectRatio },
                    ctx
                );
            },
        });
    }

    // ------------------------------------
    // Return All Enabled Tools
    // ------------------------------------

    return tools;
}
