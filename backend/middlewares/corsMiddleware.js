import cors from 'cors';
import throwError from '../utils/throwError.js';

export default cors((req, callback) => {
    const origin = req.get('Origin');
    const sameOrigin = `${req.protocol}://${req.get('Host')}`;
    if (origin && origin !== sameOrigin && origin !== process.env.FRONTEND_ORIGIN) {
        throwError('Origem não permitida.', 403);
    }
    callback(null, { origin: origin || false, methods: ['GET', 'POST'] });
});
