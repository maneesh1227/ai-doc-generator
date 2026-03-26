import express from "express";
import bodyParser from "body-parser";
import cors from "cors";
import PDFDocument from "pdfkit";
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
import { GoogleGenAI } from "@google/genai";
import axios from "axios";

const app = express();
const port = 3000;

// --- CONFIGURATION ---
//const GEMINI_API_KEY = "AIzaSyBpnUnFn8jUiHI6Juz8Bfx5o0ld1mQY184";
const GEMINI_API_KEY = "AIzaSyAb666ojvQ8K87b31Sdl-Bl_PIeb_0CW-c";
const PEXELS_API_KEY =
  "UzDLg5vHJ5mx6V9q6aHJj1LEQr0ypbajo55tzM8zgSuUCPfi06xozUdN";

// Initialize the new GenAI Client
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// Middleware
app.use(cors());
app.use(bodyParser.json());

// --- HELPER: Fetch Image from Pexels ---
async function fetchImageBuffer(keyword) {
  try {
    const searchUrl = `https://api.pexels.com/v1/search?query=${encodeURIComponent(
      keyword
    )}&per_page=1`;
    const pexelsResponse = await axios.get(searchUrl, {
      headers: { Authorization: PEXELS_API_KEY },
    });

    if (pexelsResponse.data.photos && pexelsResponse.data.photos.length > 0) {
      const imageUrl = pexelsResponse.data.photos[0].src.medium;
      const imageResponse = await axios.get(imageUrl, {
        responseType: "arraybuffer",
      });
      return imageResponse.data;
    }
  } catch (error) {
    console.warn(`Image fetch failed for '${keyword}':`, error.message);
  }
  return null;
}

// --- API ENDPOINT ---
app.post("/generate-doc", async (req, res) => {
  const { topic, pages, subTopics, includeImages } = req.body;
  console.log(`Generating Doc for: ${topic} using Gemini 2.5 Flash`);

  const wordCount = pages * 350;

  // Construct the Prompt
  const promptContent = `
        Act as a professional technical writer.
        Write detailed documentation on: "${topic}".
        ${subTopics ? `Include sub-topics: ${subTopics}.` : ""}
        Length: approximately ${wordCount} words.
        
        IMPORTANT: Return ONLY valid JSON.
        Structure:
        {
            "title": "Document Title",
            "introduction": "Intro text...",
            "sections": [
                { "heading": "Section Title", "content": "Section content..." }
            ],
            "conclusion": "Conclusion text..."
        }
    `;

  try {
    // --- NEW GENAI SDK USAGE ---
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: promptContent,
      config: {
        thinkingConfig: {
          thinkingBudget: 0, // Disables thinking as requested
        },
        responseMimeType: "application/json", // Force JSON output
      },
    });

    // Parse the response (Note: response.text is a property in this SDK, not a function)
    let rawText = response.text || "";

    // Cleanup JSON (remove markdown blocks if present)
    rawText = rawText
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();
    const docData = JSON.parse(rawText);

    // --- PDF GENERATION ---
    const doc = new PDFDocument({ margin: 50, bufferPages: true });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=${topic.replace(/\s/g, "_")}.pdf`
    );
    doc.pipe(res);

    // Title
    doc
      .font("Helvetica-Bold")
      .fontSize(26)
      .fillColor("#0056b3")
      .text(docData.title, { align: "center" });
    doc.moveDown(0.5);
    doc.moveTo(50, doc.y).lineTo(550, doc.y).strokeColor("#aaa").stroke();
    doc.moveDown(2);

    // Introduction
    doc
      .font("Helvetica-Bold")
      .fontSize(16)
      .fillColor("black")
      .text("Introduction");
    doc.moveDown(0.5);
    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor("#333")
      .text(docData.introduction, { align: "justify", lineGap: 3 });
    doc.moveDown(1.5);

    // Sections
    for (const section of docData.sections) {
      if (doc.y > 650) doc.addPage();

      doc
        .font("Helvetica-Bold")
        .fontSize(14)
        .fillColor("black")
        .text(section.heading);
      doc.moveDown(0.5);
      doc
        .font("Helvetica")
        .fontSize(11)
        .fillColor("#333")
        .text(section.content, { align: "justify", lineGap: 3 });
      doc.moveDown();

      if (includeImages) {
        const imgBuffer = await fetchImageBuffer(section.heading);
        if (imgBuffer) {
          if (doc.y > 500) doc.addPage();
          try {
            doc.image(imgBuffer, {
              fit: [450, 250],
              align: "center",
              valign: "center",
            });
            doc.moveDown(0.2);
            doc
              .font("Helvetica-Oblique")
              .fontSize(9)
              .fillColor("#666")
              .text(`Figure: ${section.heading}`, { align: "center" });
          } catch (e) {
            console.error("Img Error", e);
          }
          doc.moveDown(1.5);
        }
      }
    }

    // Conclusion
    if (doc.y > 600) doc.addPage();
    doc
      .font("Helvetica-Bold")
      .fontSize(14)
      .fillColor("black")
      .text("Conclusion");
    doc.moveDown(0.5);
    doc
      .font("Helvetica")
      .fontSize(11)
      .fillColor("#333")
      .text(docData.conclusion, { align: "justify", lineGap: 3 });

    // Footer Page Numbers
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#999")
        .text(`Page ${i + 1}`, 50, doc.page.height - 50, {
          align: "center",
          width: doc.page.width - 100,
        });
    }

    doc.end();
  } catch (error) {
    console.error("GenAI Error:", error);
    if (!res.headersSent) res.status(500).json({ error: "Generation failed" });
  }
});

app.listen(port, () => {
  console.log(`Backend running at http://localhost:${port}`);
});
