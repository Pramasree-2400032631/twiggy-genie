import { gemini, GEMINI_MODEL } from "./gemini";

async function testGemini() {
  try {
    console.log("Connecting to Gemini...");

    const response = await gemini.models.generateContent({
      model: GEMINI_MODEL,
      contents: "Say hello to Twiggy Genie in one sentence."
    });

    console.log("\nGemini response:");
    console.log(response.text);
    console.log("\nGemini connection successful!");
  } catch (error) {
    console.error("Gemini connection failed:");
    console.error(error);
    process.exitCode = 1;
  }
}

testGemini();