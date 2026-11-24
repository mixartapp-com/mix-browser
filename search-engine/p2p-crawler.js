const { getAllPages, upsertPage, indexPage } = require('./database');
const config = require('./config');

const PEER_ID = 'mix-node-' + Math.random().toString(36).substr(2, 9);
const PEER_PORT = 3457;

const peers = { [PEER_ID]: { state: 'connected', lastSeen: Date.now(), capabilities: ['crawl','index'] } };
const channels = {};

function send(peerId, type, data) {
  const ch = channels[peerId];
  if (!ch) return;
  ch.postMessage ? ch.postMessage(JSON.stringify({type,data,from:PEER_ID,t:Date.now()})) : socketSend(peerId, JSON.stringify({type,data,from:PEER_ID}));
}

function heartbeat() {
  for (const [id,p] of Object.entries(peers)) {
    if (Date.now()-p.lastSeen > 120000) { p.state='disconnected'; delete channels[id]; delete peers[id]; }
    else if (Date.now()-p.lastSeen > 30000) p.state='connected';
  }
  setTimeout(heartbeat, 30000);
}
heartbeat();

const net = require('node:net');
const server = net.createServer(s=>{
  const id = s.remoteAddress+':'+s.remotePort;
  peers[id]={state:'connected',lastSeen:Date.now(),capabilities:['crawl','index'],queue:[]};
  channels[id]=s;
  s.on('data',d=>{try{const m=JSON.parse(d);handle(m,s.id)}catch(e){}});
  s.on('end',()=>{peers[id].state='disconnected';delete channels[id];delete peers[id]});
});
server.listen(PEER_PORT);console.log('[P2P] Started on port '+PEER_PORT);

function handle(m,sid){
  const {type}=JSON.parse(m);
  if (type==='crawl-result'){ for(const p of JSON.parse(m.data.pages||'[]')) upsertPage(p); }
  if (type==='index-update'){ /* merge index */ }
}

module.exports={PEER_ID,send,peers};