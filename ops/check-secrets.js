'use strict';

const TIMEOUT_MS = 120000;

// Не копируем в журнал командную строку, traceback или произвольный stderr.
function reason(result) {
  const { code, signal, timedOut, err, out } = result;
  if (code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return 'превышен лимит вывода';
  if (timedOut) return 'тайм-аут ' + TIMEOUT_MS / 1000 + ' с';
  if (signal) return 'сигнал ' + signal;
  if (code === 'ENOENT') return 'не найден python3 или каталог проекта';
  if (code === 'EACCES') return 'нет прав на запуск python3';

  // Сообщения ihsecrets.py содержат пути и имена переменных без значений.
  const failure = /^ihsecrets: (.+)$/m.exec(err);
  if (failure) return failure[1].slice(0, 200);
  const leak = /^УТЕЧКА: (.+) содержит значение ([A-Za-z0-9_]+)$/m.exec(out);
  if (leak) return (leak[1] + ' · ' + leak[2]).slice(0, 200);
  const invalid = /^ОШИБКА JSON: (.+)$/m.exec(out);
  if (invalid) return 'ошибка JSON в ' + invalid[1].slice(0, 160);
  return 'код ' + code + (out || err ? ', ошибка скрипта' : ', нет вывода');
}

module.exports = async function checkSecrets(run, script) {
  for (const [command, label] of [['check', 'Секреты'], ['check-staged', 'Секреты в индексе']]) {
    const result = await run('python3', ['-u', script, command], { timeout: TIMEOUT_MS });
    if (result.code) throw new Error(label + ': ' + reason(result));
  }
};
