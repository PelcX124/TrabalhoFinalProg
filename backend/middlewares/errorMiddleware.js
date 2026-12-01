export default function errorMiddleware(error, req, res, next) {
    return res.status(error.status || 500).json({
        message: error.message || "Servidor está com problemas!",
        field: error.field || undefined
    })
}