// utils/cloudOcr.js
// Cloud OCR fallback for Snack/Expo Go. For demo/testing only.
// ⚠️ Sends images to a third-party service (ocr.space). Do NOT use with real patient data.

export async function cloudOcrImageAsync(uri, opts = {}) {
  const {
    apiKey = "helloworld", // demo key; rate-limited. Replace with your own key if needed.
    language = "eng",
    isTable = true,
  } = opts;

  const form = new FormData();
  form.append("apikey", apiKey);
  form.append("language", language);
  form.append("isTable", isTable ? "true" : "false");
  form.append("scale", "true");
  form.append("OCREngine", "2");
  form.append("file", {
    uri,
    name: "plan.jpg",
    type: "image/jpeg",
  });

  const res = await fetch("https://api.ocr.space/parse/image", {
    method: "POST",
    body: form,
  });

  const json = await res.json();
  if (!json || json.IsErroredOnProcessing) {
    const msg =
      (json && (json.ErrorMessage?.[0] || json.ErrorDetails)) || "OCR failed";
    throw new Error(msg);
  }

  const text = (json.ParsedResults || [])
    .map((r) => r.ParsedText || "")
    .join("\n")
    .trim();

  return text;
}
