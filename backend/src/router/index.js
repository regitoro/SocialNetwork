const express = require('express');
const authRouter = require('./auth.router');

// Router principal. server.js lo monta en /api, así que aquí todo queda bajo /api/...
const router = express.Router();

router.use('/auth', authRouter); // /api/auth/...
// Próximos dominios: router.use('/users', usersRouter), router.use('/posts', postsRouter)...

module.exports = router;
