// Load .env.local for CLI scripts (Next.js does this itself for the web app).
for (const file of [".env.local", ".env"]) {
  try {
    process.loadEnvFile(file);
  } catch {
    // file not present: fine
  }
}
