import {createOpenRouter} from '@openrouter/ai-sdk-provider'

export function getLanguageModel(){
    const apikey = process.env.OPENROUTER_API_KEY

    if(!apikey){
        console.log("OPENROUTER_API_KEY Not Provided")
    }

    const baseUrl = process.env.OPENROUTER_BASE_URL

    const openrouter = createOpenRouter({apikey , ...(baseUrl ? {baseUrl} : {})})

    return openrouter(process.env.OPENROUTER_AI_MODEL_NAME)
}

// connect to openrouter image genaration model
export function getImageModel(){
    const apikey = process.env.OPENROUTER_API_KEY;

    if(!apikey){
        console.log("OPENROUTER_API_KEY not provided")
    }

    const baseUrl = process.env.OPENROUTER_BASE_URL
 
    const openrouter = createOpenRouter({apikey , ...(baseUrl ? {baseUrl} : {})})

    return openrouter.imageModel(process.env.OPENROUTER_IMAGE_MODEL)
}