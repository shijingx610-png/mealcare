import { groupDevDatabase } from './group-dev.mjs';

// Local equivalents of the Vercel endpoints; all credentials remain server-side.
export function devApi(){return {name:'mealcare-dev-api',configureServer(server){
  server.middlewares.use('/api',async(req,res,next)=>{
    const names={'/analyze':'analyze','/photo':'photo','/group':'group'};
    const name=names[req.url?.split('?')[0]];
    if(!name)return next();
    res.status=code=>{res.statusCode=code;return res;};
    res.json=data=>{res.setHeader('Content-Type','application/json; charset=utf-8');res.end(JSON.stringify(data));};
    try {
      const chunks=[];let size=0;
      for await (const chunk of req){size+=chunk.length;if(size>10*1024*1024){res.status(413).json({error:'画像データが大きすぎます。'});return;}chunks.push(chunk);}
      req.body=Buffer.concat(chunks).toString('utf8')||'{}';
      const {default:handler}=await import(new URL('../api/'+name+'.js',import.meta.url));
      if(name==='group') req.mealcareDevDatabase=groupDevDatabase();
      await handler(req,res);
    }catch(error){console.error('Local API failed:',error.name);if(!res.headersSent)res.status(500).json({error:'処理に失敗しました。サーバー設定を確認してください。'});else res.end();}
  });
}};}
