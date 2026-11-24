/**
 * MIX Search — Голосовой поиск via Web Speech API
 * Распознавание речи на клиенте (в браузере) и отправка на сервер
 */

const speechRecognition = {
  // Проверка поддержки браузером
  supported: () => {
    return !!(window && window.SpeechRecognition || window.webkitSpeechRecognition);
  },

  // Создание распознавателя
  createRecognizer: () => {
    if (!speechRecognition.supported()) return null;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    return new SpeechRecognition();
  },

  // Настройка распознавателя
  configure: (recognition) => {
    if (!recognition) return;
    // Язык распознавания (русский)
    recognition.lang = 'ru-RU';
    // Постоянное слушание (остановим вручную)
    recognition.interimResults = false;
    // Максимальная длина фразы (в секундах)
    recognition.maxAlternatives = 1;
    recognition.continuous = false;
  },

  // Запуск распознавания
  start: (onResult, onError) => {
    if (!speechRecognition.supported()) {
      onError('Ваш браузер не поддерживает голосовой поиск');
      return;
    }

    const recognition = speechRecognition.createRecognizer();
    if (!recognition) {
      onError('Не удалось создать распознаватель');
      return;
    }

    speechRecognition.configure(recognition);

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      onResult(transcript);
    };

    recognition.onerror = (event) => {
      onError(`Ошибка распознавания: ${event.error}`);
    };

    recognition.onend = () => {
      // Автоматическая перезапуска после ошибки
      setTimeout(() => recognition.start(), 1000);
    };

    recognition.start();
  },

  // Остановка распознавания
  stop: () => {
    const recog = speechRecognition.createRecognizer();
    if (recog) recog.stop();
  }
};

module.exports = { speechRecognition };