import { Router } from 'express';
import authRouter from './routes/auth.js';
import postRouter from './routes/posts.js';
import commentRouter from './routes/comments.js';
import categoryRouter from './routes/categories.js';
import userRouter from './routes/users.js';
import adminRouter from './routes/admin.js';

export const router = Router();
router.use('/auth', authRouter);
router.use('/posts', postRouter);
router.use('/', commentRouter);
router.use('/categories', categoryRouter);
router.use('/users', userRouter);
router.use('/admin', adminRouter);
