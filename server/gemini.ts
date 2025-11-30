import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export async function generateAIResponse(context: string): Promise<string> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return "AI is not configured. Please add your GEMINI_API_KEY to use this feature.";
    }

    const systemPrompt = `You are a helpful AI assistant in a collaborative chat room. 
You help users with their questions and discussions.
Keep your responses concise, friendly, and helpful.
If the context includes recent messages, consider them when responding.`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [{ text: `${systemPrompt}\n\nChat context:\n${context}\n\nPlease provide a helpful response to the conversation above.` }],
        },
      ],
    });

    return response.text || "I apologize, but I couldn't generate a response. Please try again.";
  } catch (error: any) {
    console.error("Gemini API error:", error);
    if (error.message?.includes("API key")) {
      return "AI API key is invalid or missing. Please check your GEMINI_API_KEY configuration.";
    }
    return "I encountered an error while processing your request. Please try again.";
  }
}
