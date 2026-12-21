'use strict';

const assert = require('assert').strict;
const checkSecrets = require('../ops/check-secrets');

async function test() {
  const clean = { code: 0, out: 'проверено, утечек: 0', err: '' };
  const failed = { code: 1, out: '', err: '' };
  const calls = [];
  function run(...results) {
    calls.length = 0;
    return async (cmd, args, opts) => {
      assert.equal(cmd, 'python3');
      assert.deepEqual(args.slice(0, 2), ['-u', 'ihsecrets.py']);
      assert.equal(opts.timeout, 120000);
      calls.push(args[2]);
      return results.shift();
    };
  }

  await checkSecrets(run(clean, clean), 'ihsecrets.py');
  assert.deepEqual(calls, ['check', 'check-staged']);

  for (const [result, reason] of [
    [{ timedOut: true, signal: 'SIGTERM' }, 'тайм-аут 120 с'],
    [{ signal: 'SIGKILL' }, 'сигнал SIGKILL'],
    [{ code: 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER' }, 'превышен лимит вывода'],
    [{ code: 2 }, 'код 2, нет вывода'],
    [{ err: 'Traceback\nsensitive data' }, 'код 1, ошибка скрипта'],
    [{ err: 'ihsecrets: нет правил для project.json' }, 'нет правил для project.json'],
    [{ out: 'ОШИБКА JSON: test.db' }, 'ошибка JSON в test.db'],
    [{ err: 'warning', out: 'УТЕЧКА: a.db содержит значение TEST_KEY\nпроверено, утечек: 1' }, 'a.db · TEST_KEY']
  ]) {
    await assert.rejects(checkSecrets(run({ ...failed, ...result }), 'ihsecrets.py'),
      { message: 'Секреты: ' + reason });
    assert.deepEqual(calls, ['check']);
  }

  await assert.rejects(checkSecrets(run(clean, failed), 'ihsecrets.py'),
    { message: 'Секреты в индексе: код 1, нет вывода' });
  assert.deepEqual(calls, ['check', 'check-staged']);
}

test().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
