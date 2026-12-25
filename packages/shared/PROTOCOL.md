# Общий протокол игры

Для работы используйте Node.js 24 и npm. Из корня репозитория выполните `npm ci`, `npm run check`, `npm test` и `npm run build`. Общие модули собираются в `dist/packages`. Клиент и сервер подключаются к сборке по мере появления точек входа.

| Задача | Путь от корня |
| --- | --- |
| Типы, схемы Zod, длительности и баллы | `packages/shared/index.ts` |
| Сценарии для разработки интерфейса | `packages/shared/fixtures.ts` |
| Реестр `games` для участника 3 | `packages/games/index.ts` |
| Клиент, запуск через `npm run dev:web` | `apps/web/index.html` |
| Сервер, запуск через `npm run dev:server` | `apps/server/index.ts` |

Используйте относительные импорты с расширением .ts. Из файла в apps/web это `../../packages/shared/index.ts`. Код игр запускается только на сервере. Клиенту нужны Board, сетевые сообщения и схемы проверки. Тестовые данные импортируются отдельно, не подключайте их в рабочей версии.

## Обмен сообщениями

Один текстовый кадр WebSocket содержит один JSON-объект. После разбора JSON проверьте его через `clientMessage.safeParse` на сервере и `serverMessage.safeParse` на клиенте. Неизвестные поля отклоняются. Схема проверяет форму данных. Проверка личности, прав, времени и допустимости хода возлагается на сервер.

1. Вход через auth с initData. Для локальных тестов предусмотрен dev. Затем сервер присылает welcome и state. В welcome поле startCode равно null, если нет приглашения. Значение room=null означает, что игрок вне комнаты.
2. Команды create или join, затем ready. Ведущий отправляет start. При изменениях каждому игроку приходит свежий персональный state. Время now, startsAt и endsAt задаётся в миллисекундах Unix. Сдвиг часов можно оценить через ping и pong. Клиент использует тот же heartbeat для локальной оценки RTT (медиана пяти последних измерений); отдельные пакеты, передача результата на сервер и связь RTT с начислением очков не нужны.
3. В арене передавайте control, как описано ниже. Для тестовых кнопочных заданий при нажатии отправляйте roundId текущего раунда, task текущего поля, id кнопки и очередной seq. На новом раунде начните с 1. После переподключения продолжите с lastSeq + 1, отбросив старые нажатия.
4. После finished ведущий может вернуть всех в лобби командой rematch. Выход из комнаты — leave.

## Общая арена

Во время playing поле room.arena содержит seats (id игроков в порядке мест с нуля), scores, ms, scene, action и directions. Клиент сопоставляет selfId со своим местом. На каждую комнату работает одна серверная симуляция с шагом 20 мс. Сцена отрисовывается на холсте 960 × 600. На изменения направления и нажатие или отпускание кнопки отправляйте состояние управления.

```json
{"type":"control","roundId":"match-1-round-1","seq":1,"x":1,"y":0,"held":true}
```

Компоненты направления находятся в диапазоне от −1 до 1. При отпускании обнулите направление или held. Клиент не может выбирать чужое место. Таймер показывает максимальное оставшееся время. Движок может закончить раунд раньше. Для игр без фиксированного конца установлен предел 60 секунд, для гонки — 75. После разрыва связи сервер сбрасывает управление.

Пример для кнопки «15» в `fixtures.playing`

```json
{"type":"press","roundId":"match-1-round-1","seq":1,"task":"q1","button":"2"}
```

## Значения полей по фазам

| phase | round, roundId, game | startsAt | endsAt | board | results |
| --- | --- | --- | --- | --- | --- |
| lobby | 0, null, null | null | null | null | пусто |
| intro | 1–5, ID, игра | начало игры | конец игры | null | пусто |
| playing | 1–5, ID, игра | начало игры | конец игры | личное поле | пусто |
| results | 1–5, ID, игра | null | конец показа итогов | null | за раунд |
| finished | последний раунд, ID, игра | null | null | null | за последний раунд |

В lobby строки title и rules пусты. В lobby и intro значение lastSeq равно 0. Итоговый рейтинг строится по players[].total. Значение score может быть отрицательным. Баллы за место берутся из POINTS_BY_PLACE по индексу place − 1. При ничьей место равно единице плюс количество участников со строго лучшим результатом.

## Независимая разработка

- Для интерфейса доступны `fixtures.welcome`, `outside`, `lobby`, `intro`, `playing`, `reconnect`, `results`, `tie`, `finished` и `pong` в объекте fixtures. Отдельно экспортированы массив errors и examplePress. Время в примерах фиксированное. Для демонстрации таймера используйте now из снимка как начальное показание часов.
- Боевой реестр содержит 12 арен. Снимки с кнопками оставлены для независимой проверки интерфейса и протокола.

### Arcade rooms

Send `{"type":"create","mode":"arcade"}` to create the new mode; omitting `mode` retains classic creation. Such snapshots carry `mode:"arcade"` and `matchRounds`. The two shared-score races (harbor and catapult) work with 2–4 players; a third hockey round is included only with 2 or 4 players. All use the existing sequenced `control` message, axis x=0, y=0, with `held` transitions. The cancellation edge is `x=0,y=-1,held=false`. The server validates edges, selects the hockey receiver and computes outcomes. The arcade arena carries a public `scene:{kind,data}` and per-seat scores.
