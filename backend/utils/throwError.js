export default function throwError(message, status){
    let error = new Error(message)
    error.status = status;
    throw error
}