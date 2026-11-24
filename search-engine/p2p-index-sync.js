const { getAllPages, getTermIndex, setTermIndex, upsertPage } = require('./database');
const { send } = require('./p2p-crawler');
const config = require('./config');

const PEER_ID = 'mix-node-' + Math.random().toString(36).substr(2, 9);

// Синхронизация терминного индекса с пирами
function syncIndexWithPeer(peerId) {
  send(peerId, 'index-request', {
    myPeerId: PEER_ID,
    myIndex: getTermIndex(),
    myPages: getAllPages()
  });
}

// Обработка запроса на синхронизацию индекса от пира
function handleIndexRequest(fromPeer, myIndex, myPages) {
  // Слияние индексов: обновляем свои термы данными пира, наоборот
  const theirIndex = myIndex; // индекс пира
  const theirPages = myPages; // страницы пира
  
  // Обновляем свой индекс данными пира
  for (const [term, entries] of Object.entries(theirIndex)) {
    if (!getTermIndex()[term]) {
      // Термина нет у нас, добавляем
      // (в реальности нужно более сложное слияние)
    }
  }
  
  // Отправляем свой индекс пиру
  send(fromPeer, 'index-response', {
    peerPeerId: PEER_ID,
    theirIndex: getTermIndex(),
    theirPages: getAllPages()
  });
}

// Обработка ответа на запрос индекса
function handleIndexResponse(fromPeer, theirIndex, theirPages) {
  // Слияние индекса с данными пира
  const currentIndex = getTermIndex();
  
  for (const [term, entries] of Object.entries(theirIndex)) {
    // Добавляем термины пира в свой индекс
    if (!currentIndex[term]) {
      currentIndex[term] = entries;
    } else {
      // Объединяем: если термин уже есть, обновляем tf значения
      for (const entry of entries) {
        const existing = currentIndex[term].find(e => e.url === entry.url);
        if (existing) {
          entry.tf = Math.max(existing.tf, entry.tf);
        } else {
          currentIndex[term].push(entry);
        }
      }
    }
  }
  
  setTermIndex(currentIndex);
  save();
}

// Экспорт публичного API
module.exports = {
  syncIndexWithPeer,
  handleIndexRequest,
  handleIndexResponse
};