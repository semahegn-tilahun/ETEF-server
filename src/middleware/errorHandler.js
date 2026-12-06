export function notFoundHandler(req, res) {
  res.status(404).json({ success: false, message: "Route not found", requestId: req.requestId });
}

export function errorHandler(error, req, res, next) {
  console.error(`[${req.requestId || "no-request-id"}]`, error);
  if (res.headersSent) return next(error);
  const multerTooLarge = error.code === "LIMIT_FILE_SIZE";
  const multerInvalid = typeof error.code === "string" && error.code.startsWith("LIMIT_");
  const status = Number(error.status) || (error.type === "entity.too.large" || multerTooLarge ? 413 : (multerInvalid ? 400 : 500));
  const message = error.type === "entity.too.large" || multerTooLarge
    ? "Uploaded file or request body is too large."
    : (error.expose || multerInvalid ? error.message : "Internal server error");
  res.status(status).json({ success: false, message, requestId: req.requestId });
}
