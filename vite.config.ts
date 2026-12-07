import {defineConfig, type Plugin, type Connect} from 'vite';
import react from '@vitejs/plugin-react';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';

function localSolver(): Plugin {
  const script = fileURLToPath(new URL('./solver/lchs.py',import.meta.url));
  let busy = false;
  const middleware: Connect.NextHandleFunction = (req,res,next) => {
    if (req.url !== '/api/lchs/mesh') return next();
    res.setHeader('Content-Type','application/json; charset=utf-8');
    const fail = (status:number, error:string) => {
      res.statusCode=status;
      res.end(JSON.stringify({error}));
    };
    if (req.method !== 'POST') return fail(405,'Use POST com JSON.');
    if (req.headers.origin && URL.canParse(req.headers.origin) && new URL(req.headers.origin).host !== req.headers.host) {
      return fail(403,'Origem diferente do endereço da aplicação.');
    }
    if (req.headers['content-type']?.split(';')[0] !== 'application/json') return fail(415,'Envie JSON.');
    if (busy) return fail(429,'Já existe uma análise em execução.');
    let body='';
    req.setEncoding('utf8');
    req.on('data',(chunk:string)=>{
      body+=chunk;
      if (body.length>4096 && !res.writableEnded) fail(413,'Entrada excede 4 KB.');
    });
    req.on('end',()=>{
      if (res.writableEnded) return;
      if (busy) return fail(429,'Já existe uma análise em execução.');
      try {JSON.parse(body);} catch {return fail(400,'JSON inválido.');}
      busy=true;
      const child=execFile(process.env.CONNECT_PYTHON || 'python3',[script],{timeout:160_000,maxBuffer:16*1024*1024},
        (error,stdout)=>{
          busy=false;
          try {
            const data=JSON.parse(stdout);
            res.statusCode=error ? 422 : 200;
            res.end(JSON.stringify(data));
          } catch {
            fail(500,'O processo do solver não retornou resultados. Confira PATH, Python e o tempo de execução.');
          }
        });
      child.stdin?.on('error',()=>{});
      child.stdin?.end(body);
    });
  };
  return {name:'connect-struct-local-solver',configureServer(server){server.middlewares.use(middleware);},
    configurePreviewServer(server){server.middlewares.use(middleware);}};
}
export default defineConfig({plugins:[react(),localSolver()],server:{host:'127.0.0.1'},preview:{host:'127.0.0.1'}});
