import {Router} from 'express';
import {database} from '../db.js';
import {authenticate} from '../middleware/authenticate.js';
const router=Router();router.use(authenticate);
router.get('/',async(_req,res,next)=>{try{const rows=await(await database()).collection('funds').find().sort({createdAt:-1}).limit(200).toArray();res.json(rows)}catch(e){next(e)}});
router.post('/record',async(_req,res)=>res.status(405).json({error:'Funding records are only created by the verified Stripe webhook'}));
export default router;
