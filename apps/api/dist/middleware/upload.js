import fs from "node:fs";
import path from "node:path";
import multer from "multer";
const uploadDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}
const storage = multer.diskStorage({
    destination: uploadDir,
    filename: (_, file, cb) => {
        const clean = file.originalname.replace(/[^a-zA-Z0-9_.-]/g, "_");
        cb(null, `${Date.now()}_${clean}`);
    }
});
export const upload = multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_, file, cb) => {
        const allowed = ["application/pdf", "image/png", "image/jpeg"];
        cb(null, allowed.includes(file.mimetype));
    }
});
