import {Router} from 'express';
import Stripe from 'stripe';
import {z} from 'zod';
import {authenticate} from '../middleware/authenticate.js';
import {clientAppUrl} from '../config.js';

const router=Router();const stripe=()=>{if(!process.env.STRIPE_SECRET_KEY)throw new Error('Stripe is not configured');return new Stripe(process.env.STRIPE_SECRET_KEY)};
router.post('/checkout',authenticate,async(req,res,next)=>{try{const parsed=z.object({amount:z.number().int().min(50).max(1000000)}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Choose an amount between ৳50 and ৳1,000,000'});const session=await stripe().checkout.sessions.create({mode:'payment',currency:'bdt',line_items:[{quantity:1,price_data:{currency:'bdt',unit_amount:parsed.data.amount*100,product_data:{name:'Lifeline community contribution',description:'Support community blood donation coordination'}}}],metadata:{userId:req.identity!.id,email:req.identity!.email,name:req.identity!.name||'',amount:String(parsed.data.amount)},success_url:`${clientAppUrl}/dashboard/funding?payment=success`,cancel_url:`${clientAppUrl}/dashboard/funding?payment=cancelled`});res.json({url:session.url})}catch(e){next(e)}});
export default router;

