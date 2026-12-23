import type {NextFunction,Request,Response} from 'express';
import {createRemoteJWKSet,jwtVerify} from 'jose';
import {ObjectId} from 'mongodb';
import {database} from '../db.js';

declare global { namespace Express { interface Request { identity?:{id:string;email:string;name:string;role:string;status:string} } } }
let jwks:ReturnType<typeof createRemoteJWKSet>|undefined;
export async function authenticate(req:Request,res:Response,next:NextFunction){
 try{
  const token=req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return res.status(401).json({error:'Authentication required'});
  const issuer=process.env.BETTER_AUTH_URL||'http://localhost:4000';
  jwks??=createRemoteJWKSet(new URL(`${issuer}/api/auth/jwks`));
  const {payload}=await jwtVerify(token,jwks,{issuer,audience:issuer});
  if(typeof payload.sub!=='string')return res.status(401).json({error:'Invalid access token'});
  if(!ObjectId.isValid(payload.sub))return res.status(401).json({error:'Invalid access token'});
  const user=await (await database()).collection('user').findOne({_id:new ObjectId(payload.sub)});
  if(!user)return res.status(403).json({error:'This account is not active'});
  req.identity={id:user._id.toString(),email:user.email,name:user.name||'',role:user.role||'donor',status:user.status||'active'};
  next();
 }catch{return res.status(401).json({error:'Session expired or invalid'});}
}
export function allow(...roles:string[]){return(req:Request,res:Response,next:NextFunction)=>{if(!req.identity)return res.status(401).json({error:'Authentication required'});if(!roles.includes(req.identity.role))return res.status(403).json({error:'You do not have permission to do this'});next();};}
