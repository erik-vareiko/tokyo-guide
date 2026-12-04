import type { Cat, Dish, PoiKind } from './types';

export const RATE = 173.6; // ECB, 3 Dec 2026: €1 = ¥173.6
export const TRIP_START = new Date(2026, 11, 4);
export const TRIP_DAYS = 8;

export const CATS: Record<Cat, { label: string; color: string }> = {
  food: { label: 'Еда', color: '#ff9f1c' },
  shop: { label: 'Одежда', color: '#b18cff' },
  anime: { label: 'Аниме и игры', color: '#ff5fa8' },
  bars: { label: 'Бары', color: '#3db4f2' },
  karaoke: { label: 'Караоке', color: '#4ade80' },
  act: { label: 'Активности', color: '#d6a86c' },
  event: { label: 'Декабрь', color: '#f5d04c' },
  trip: { label: 'За город', color: '#94a3b8' },
};

export const POI: Record<PoiKind, { label: string; one: string; color: string; note: string }> = {
  toilets: { label: 'Туалеты', one: 'Туалет', color: '#5b9cff', note: 'Общественные туалеты из OpenStreetMap. Ещё туалеты есть почти на каждой станции и во многих конбини.' },
  bins: { label: 'Урны', one: 'Урна', color: '#3ccf9e', note: 'Урн на улицах Токио мало. Надёжнее всего — у конбини и рядом с автоматами с напитками (там бутылки и банки).' },
  smoking: { label: 'Курилки', one: 'Курилка', color: '#c7c7cc', note: 'Курить на улице в центре Токио нельзя почти везде — только в отмеченных зонах. Штраф до ¥2,000.' },
  konbini: { label: 'Конбини', one: 'Конбини', color: '#ffb020', note: 'Круглосуточные магазины: урна у входа, часто туалет, банкомат 7-Eleven, еда и пополнение Suica.' },
  exchange: { label: 'Обмен валют', one: 'Обменник', color: '#2dd4bf', note: 'Лучший курс за наличные евро — Daikokuya и World Currency Shop, у Travelex и автоматов хуже. Берите паспорт. Снятие иен картой в банкомате 7-Eleven часто выгоднее любого обменника — выбирайте списание в иенах.' },
};

/** Order in the layers sheet and the "nearby" grid. */
export const POI_ORDER: PoiKind[] = ['toilets', 'bins', 'smoking', 'konbini', 'exchange'];

export const TYPES: Record<string, string> = {
  ramen: 'рамен', sushi: 'суши', izakaya: 'идзакая', yakitori: 'якитори', monja: 'монджа', chanko: 'тянко-набэ',
  tonkatsu: 'тонкацу', wagyu: 'вагю', meat: 'мясо', sukiyaki: 'сукияки', soba: 'соба', kaiseki: 'японская кухня', unagi: 'угорь', tempura: 'темпура', market: 'рынок', sweets: 'сладости', cafe: 'кафе', other: 'еда',
  clothes: 'одежда', vintage: 'секонд и винтаж', department: 'торговый центр', discount: 'дискаунтер', souvenirs: 'сувениры',
  anime: 'аниме', games: 'игры', bar: 'бар', alley: 'бар-аллея', club: 'клуб', karaoke: 'караоке', craftbeer: 'крафт-пиво',
  themed: 'тематический бар', sight: 'достопримечательность', view: 'смотровая', museum: 'музей', onsen: 'баня',
  experience: 'впечатление', arcade: 'аркады', illumination: 'иллюминация', event: 'событие', daytrip: 'поездка на день',
};

export const DAYS = ['пт 4', 'сб 5', 'вс 6', 'пн 7', 'вт 8', 'ср 9', 'чт 10', 'пт 11'];

/** [title, text, stop names, warning] */
export const PLAN: [string, string, string[], string][] = [
  ['Асакуса вечером', 'Пока Kamiya Bar открыт (до 20:00) — рюмка Денки-брана, потом ужин на Hoppy Street и пиво с видом в Asahi Sky Room. Сэнсо-дзи с подсветкой почти пуст после 18:00. Затем мост с бамбуковыми фонарями к Скайтри и сэнто Daikoku-yu — оно работает до утра. Любителям техно: в WOMB вечеринка WICKED.',
    ['Kamiya Bar', 'Senso-ji и Каминаримон', 'Asakusa Hoppy Street', 'Shochan (Hoppy Street)', 'Asahi Sky Room', 'Сумида: бамбуковые фонари', 'Сэнто Daikoku-yu'],
    'Kamiya Bar закрыт по вторникам — сегодня лучший шанс.'],
  ['Харадзюку и Сибуя', 'Утром Мэйдзи-дзингу, затем Такэсита-дори и Cat Street с секондами RAGTAG и Kindal. Обед — юдзу-рамен в AFURI. В Shibuya PARCO целый этаж игровых магазинов. На закате Shibuya Sky (бронируйте заранее), вечером стоячие суши, Нонбэй-ёкотё и караоке или клуб.',
    ['Meiji Jingu', 'Takeshita Street', 'Kindal Harajuku', 'Cat Street', 'RAGTAG Harajuku', 'AFURI Harajuku', 'Shibuya PARCO 6F: Nintendo, Pokémon, Capcom, SEGA, Jump', 'MEGA Don Quijote Shibuya', 'Shibuya Sky', 'Uogashi Nihon-ichi Shibuya', 'Shibuya Nonbei Yokocho', 'Karaoke Kan Shibuya'],
    'Последний Hanzomon из Сибуи к Осиагэ в выходные — 23:40. Клубы: Circus Tokyo и Unit. Альтернатива вечера — фейерверк на Одайбе в 19:00.'],
  ['Акихабара и Уэно', 'С утра Super Potato и Radio Kaikan, к полудню открывается Mandarake. Дешёвые ретро-игры — в Surugaya и Book-Off. Обед — гюкацу в Уэно, потом рынок Амэёко. Вечером аркады GiGO, бар Tokyo Video Gamers и караоке в аниме-комнатах Pasela.',
    ['Super Potato', 'Akihabara Radio Kaikan', 'Surugaya Akihabara', 'Mandarake Complex', 'Animate Akihabara', 'BOOKOFF Akihabara', 'Gyukatsu Motomura Ueno', 'Ameyoko', 'GiGO Akihabara', 'Tokyo Video Gamers', 'Karaoke Pasela Akihabara'],
    'В воскресенье закрыты Цукидзи, Nakiryu и Tonkatsu Aoki — поэтому сегодня Акихабара.'],
  ['Цукидзи, Гиндза, MAPPA', 'Завтрак на рынке Цукидзи, затем UNIQLO Ginza с аниме-футболками UT. Последний день MAPPA EXPO — раскадровки Jujutsu Kaisen и Chainsaw Man. Вечером золотые деревья Маруноути, ужин в Nemuro Hanamaru или под арками Юракутё.',
    ['Tsukiji Outer Market', 'UNIQLO Ginza', 'MAPPA EXPO', 'Marunouchi Illumination', 'Tokyo Character Street', 'Nemuro Hanamaru KITTE', 'Motsuyaki Ton Ton'],
    'В понедельник закрыты Edo-Tokyo Museum, сады Императорского дворца и Shinjuku Gyoen.'],
  ['Икэбукуро, Накано, Коэндзи', 'Самый большой Animate в мире, Otome Road, Pokémon Center Mega Tokyo и 3000 гачапон-автоматов. Обед — тантанмэн в Nakiryu (номерки с 8:00). После обеда — Nakano Broadway и винтажные улицы Коэндзи.',
    ['Nakiryu', 'Animate Ikebukuro', 'Otome Road', 'Pokémon Center Mega Tokyo', 'Gashapon Department Store', 'Ikebukuro PARCO: Jump Shop + Capcom Store', 'Nakano Broadway', 'Koenji: улицы Pal и Look'],
    'Во вторник закрыты Kamiya Bar, teamLab Borderless, 8bit Cafe и многие лавки Асакусы.'],
  ['Симокитадзава и Синдзюку', 'Винтаж в Симокитадзаве с полудня. Потом Синдзюку: Square Enix Cafe, BEAMS JAPAN, Onitsuka Tiger. Закат со смотровой мэрии (бесплатно), цукэмэн в Fuunji, Омоидэ-ёкотё и микробары Голден-гай. Финал — 8bit Cafe.',
    ['New York Joe Exchange', 'Flamingo Shimokitazawa', 'reload', 'Смотровые мэрии Токио', 'Fuunji', 'Square Enix Cafe & Shop', 'BEAMS JAPAN Shinjuku', 'Onitsuka Tiger Shinjuku', 'Omoide Yokocho', 'Shinjuku Golden Gai', 'Deathmatch in Hell', '8bit Cafe'],
    'Обходите зазывал в Кабукичо. Последние JR Sobu на восток — около 0:00.'],
  ['Тоёсу, Одайба, рождественский рынок', 'teamLab Planets утром, обед в Senkyaku Banrai, затем Одайба: голова Unicorn Gundam, Gundam Base, Round1 или Joypolis. Вечером — рождественский рынок у Tokyo Tower. Вариант: целый день в Камакуре или Хаконэ.',
    ['teamLab Planets', 'Toyosu Senkyaku Banrai', 'Одайба: голова Unicorn Gundam + Gundam Base', 'Round1 Spo-Cha DiverCity', 'Tokyo Christmas Market (парк Сиба)', 'Tokyo Tower'],
    'teamLab дешевле в поздний слот — можно поменять порядок и закончить день там.'],
  ['Рёгоку, Скайтри и сувениры', 'Edo-Tokyo Museum и тянко на обед у сумо-арены. Затем Скайтри и Solamachi: Pokémon Center, Jump Shop и Ghibli в одном здании. Последний перекус на ретро-улице Кирикира Татибана.',
    ['Edo-Tokyo Museum', 'Chanko Kirishima', 'Ryogoku Edo NOREN', 'Tokyo Skytree', 'Solamachi: Pokémon Center, Jump Shop, Ghibli', 'Tokyo Solamachi', 'Kirakira Tachibana'],
    'Если улетаете 11-го: в аэропорту до регистрации пройдите киоск tax-free — без этого налог не вернут.'],
];

export const CLOSED: [string, string][] = [
  ['вс 6', 'Цукидзи, рынок Тоёсу, Nakiryu, Tonkatsu Aoki, Chanko Kawasaki, Deathmatch in Hell, Shot Bar Zoetrope'],
  ['пн 7', 'Edo-Tokyo Museum, Hokusai Museum, сады Императорского дворца, Shinjuku Gyoen, Chanko Kirishima, Chomeiji Sakuramochi'],
  ['вт 8', 'teamLab Borderless, Kamiya Bar, 8bit Cafe, Daikoku-yu, Kototoi Dango, Naniwaya, Sometaro, Shochan, Kameido Gyoza, Ramen Minmin, музей Гибли'],
  ['ср 9', 'Tonkatsu Yutaka, Sometaro, Chanko Kawasaki, Higashi-Mukojima Coffee, Jiman Kusamochi, Ramen Minmin; Цукидзи — проверьте календарь'],
  ['пт 11', 'Сады Императорского дворца'],
  ['пн–чт', 'Miyata Beer работает только пт–вс, Tsuta — только чт–вс, Ramen Hikifune закрыт пн–вт'],
];

/** [label, category colour key, yen for 8 days at €550] */
export const SPLIT: [string, Cat, number][] = [
  ['Еда', 'food', 36000],
  ['Билеты и активности', 'act', 18000],
  ['Шопинг', 'shop', 15000],
  ['Бары и караоке', 'bars', 14000],
  ['Транспорт', 'trip', 9000],
  ['Запас', 'event', 3500],
];

export const DISHES: Record<Dish, string> = {
  ramen: 'Рамен', tsukemen: 'Цукэмэн', soba: 'Соба и удон', sushi: 'Суши', seafood: 'Морепродукты', wagyu: 'Вагю',
  meat: 'Якинику и мясо', sukiyaki: 'Сукияки и сябу-сябу', yakitori: 'Якитори', izakaya: 'Идзакая', tonkatsu: 'Тонкацу',
  tempura: 'Темпура', unagi: 'Угорь', kaiseki: 'Кайсэки и васёку', gyoza: 'Гёдза', monja: 'Монджа', okonomiyaki: 'Окономияки',
  chanko: 'Тянко-набэ', curry: 'Карри', street: 'Уличная еда', sweets: 'Сладости', coffee: 'Кофе и завтрак',
};

export const PAY_LABEL = { cash: 'Только наличные', card: 'Можно картой', ic: 'Suica / PayPay, без карт', nocash: 'Только безнал' } as const;
export const PRICE_LABEL = { 1: 'до ¥1,500', 2: '¥1,500–3,000', 3: '¥3,000–6,000', 4: '¥6,000–10,000' } as const;
/** Upper bounds offered as filter chips. */
export const PRICE_CHIPS: [number, string][] = [[1, 'до ¥1,500'], [2, 'до ¥3,000'], [3, 'до ¥6,000']];
