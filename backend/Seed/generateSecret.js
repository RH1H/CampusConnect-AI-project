
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// Generate a cryptographically secure 64-byte secret
const jwtSecret = crypto.randomBytes(64).toString("hex");

const envPath = path.join(__dirname, "../.env");

let envContent = "";

if (fs.existsSync(envPath)) {
  envContent = fs.readFileSync(envPath, "utf8");
}

// Update JWT_SECRET if it already exists; otherwise add it.
if (/^JWT_SECRET=.*$/m.test(envContent)) {
  envContent = envContent.replace(
    /^JWT_SECRET=.*$/m,
    `JWT_SECRET=${jwtSecret}`
  );
} else {
  envContent +=
    `${envContent.endsWith("\n") || !envContent ? "" : "\n"}` +
    `JWT_SECRET=${jwtSecret}\n`;
}

fs.writeFileSync(envPath, envContent, "utf8");

console.log("JWT_SECRET generated successfully.");
console.log("Updated backend/.env");
