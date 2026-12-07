import { Router } from 'express';

import * as AuthController from '@/controllers/auth.controller.js';
import { authorization } from '@/middlewares/authorization.js';
import { loginAccountLimiter, loginIpLimiter } from '@/middlewares/login-limiter.js';
import { passwordLimiter } from '@/middlewares/password-limiter.js';
import { recoveryCodeLimiter } from '@/middlewares/recovery-code-limiter.js';
import { registerLimiter } from '@/middlewares/register-limiter.js';

const router = Router();

// Registrasi dan login adalah endpoint sensitif: selalu lewat rate limiter.
router.post('/sign-up', registerLimiter, AuthController.signUp);
router.post('/sign-in', loginIpLimiter, loginAccountLimiter, AuthController.signIn);

// Profil butuh identitas dari access token.
router.get('/me', authorization, AuthController.me);

// Aksi sensitif: wajib token valid dan dibatasi laju.
router.patch('/password', authorization, passwordLimiter, AuthController.changePassword);
router.post(
  '/recovery-code',
  authorization,
  recoveryCodeLimiter,
  AuthController.regenerateRecoveryCode,
);

export default router;
