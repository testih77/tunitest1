import { verifyAccessToken } from "../utils/jwt.js";
export function requireAuth(req, res, next) {
    const authHeader = req.header("authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Unauthorized" });
    }
    const token = authHeader.substring(7);
    try {
        const payload = verifyAccessToken(token);
        req.auth = { userId: payload.sub, role: payload.role };
        return next();
    }
    catch {
        return res.status(401).json({ message: "Invalid token" });
    }
}
export function requireRoles(...roles) {
    return (req, res, next) => {
        if (!req.auth || !roles.includes(req.auth.role)) {
            return res.status(403).json({ message: "Forbidden" });
        }
        return next();
    };
}
