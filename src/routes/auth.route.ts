import { Router } from 'express';

import * as AuthController from '@/controllers/auth.controller.js';
import { authorization } from '@/middlewares/authorization.js';
import { loginAccountLimiter, loginIpLimiter } from '@/middlewares/login-limiter.js';
import { registerLimiter } from '@/middlewares/register-limiter.js';

const router = Router();

// Registrasi dan login adalah endpoint sensitif: selalu lewat rate limiter.
router.post('/sign-up', registerLimiter, AuthController.signUp);
router.post('/sign-in', loginIpLimiter, loginAccountLimiter, AuthController.signIn);

// Profil butuh identitas dari access token.
router.get('/me', authorization, AuthController.me);

export default router;
