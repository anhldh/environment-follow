import { defineConfig } from "prisma/config";

// Node >=20.12 co san loader cho .env, khong can package dotenv.
try {
  process.loadEnvFile(".env");
} catch {
  // .env khong ton tai -> dua vao bien moi truong san co
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
