/** @type {import('next').NextConfig} */
const nextConfig = {
  // Make sure the prompt files and rules JSON are available to the API routes.
  outputFileTracingIncludes: { "/api/**": ["./prompts/**", "./data/**"] },
};
export default nextConfig;
