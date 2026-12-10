#!/usr/bin/env node
// Source-only build step: package a trusted renderer, never scripts from a workspace.
import fs from 'node:fs';
import {createHash} from 'node:crypto';
const client=new URL('./client.js',import.meta.url);
let template=fs.readFileSync(new URL('./architecture-template.html',import.meta.url),'utf8');
const historyLine="      history.replaceState(null, '', id ? " + '\x60' + '#\x24{encodeURIComponent(id)}' + '\x60' + ' : location.pathname + location.search);';
if(!template.includes(historyLine)) throw new Error('Template history adapter is stale; inspect the renderer before rebuilding');
template=template.replace(historyLine,"      if (location.protocol !== 'about:') {\n"+historyLine+"\n      }");
const script=template.match(/<script>\r?\n([\s\S]*?)<\/script>/);
if(!script) throw new Error('Trusted template must contain one renderer script');
// Hash the exact script text between the tags (including its initial newline).
const scriptText=template.match(/<script>([\s\S]*?)<\/script>/)[1];
const hash=createHash('sha256').update(scriptText).digest('base64');
const csp="default-src 'none'; script-src 'sha256-"+hash+"'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'; connect-src 'none'; frame-src 'none'";
template=template.replace(/<head>/,"<head>\n<meta http-equiv=\"Content-Security-Policy\" content=\""+csp+"\">");
const source=fs.readFileSync(client,'utf8');
const marker=/  \/\/ <ff-trusted-architecture-template>[\s\S]*?  \/\/ <\/ff-trusted-architecture-template>/g;
if([...source.matchAll(marker)].length!==1) throw new Error('Expected one generated trusted-template region');
const next=source.replace(marker,()=>"  // <ff-trusted-architecture-template>\n  var FF_ARCHITECTURE_TEMPLATE = "+JSON.stringify(template)+";\n  // </ff-trusted-architecture-template>");
if(process.argv.includes('--check')) {if(next!==source){console.error('Trusted client template is stale; run node dsh-plugin/build-client.mjs');process.exitCode=1;}}
else if(next!==source) fs.writeFileSync(client,next);
