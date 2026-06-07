// Ссылки на разные узлы вашей базы данных Firebase
const FIREBASE_QUEUE_URL = "https://tankizakaz-e9dc7-default-rtdb.europe-west1.firebasedatabase.app/queue.json";
const FIREBASE_SETTINGS_URL = "https://tankizakaz-e9dc7-default-rtdb.europe-west1.firebasedatabase.app/settings.json";

let queue = [];
// Пороги цен по умолчанию
let priceSettings = {
    low: 150,
    medium: 300,
    high: 600,
    epic: 1000
};

const isAdmin = new URLSearchParams(window.location.search).get('admin') === '1';

// Если мы зашли как админ — показываем панели управления
if (isAdmin) {
    document.getElementById('admin-panel').style.display = 'block';
    document.getElementById('settings-panel').style.display = 'block';
    document.body.style.background = '#090a0c'; // Темный фон для удобства администрирования
}

// Загрузка настроек цен из Firebase (вызывается при старте страницы)
async function loadSettings() {
    try {
        const response = await fetch(FIREBASE_SETTINGS_URL);
        if (response.ok) {
            const data = await response.json();
            if (data) {
                priceSettings = data;
                // Заполняем инпуты настроек текущими значениями
                if (isAdmin) {
                    document.getElementById('setLow').value = priceSettings.low || 150;
                    document.getElementById('setMedium').value = priceSettings.medium || 300;
                    document.getElementById('setHigh').value = priceSettings.high || 600;
                    document.getElementById('setEpic').value = priceSettings.epic || 1000;
                }
            }
        }
    } catch (e) {
        console.error("Ошибка загрузки настроек цен:", e);
    }
}

// Сохранение настроек цен из админки в Firebase
async function saveSettings() {
    const low = parseInt(document.getElementById('setLow').value) || 150;
    const medium = parseInt(document.getElementById('setMedium').value) || 300;
    const high = parseInt(document.getElementById('setHigh').value) || 600;
    const epic = parseInt(document.getElementById('setEpic').value) || 1000;

    priceSettings = { low, medium, high, epic };

    try {
        await fetch(FIREBASE_SETTINGS_URL, {
            method: 'PUT',
            body: JSON.stringify(priceSettings)
        });
        alert("Цены успешно обновлены!");
        updateUI();
    } catch (e) {
        console.error("Ошибка сохранения настроек:", e);
        alert("Не удалось сохранить настройки.");
    }
}

// Получение данных из базы в реальном времени
async function listenToFirebase() {
    try {
        // Синхронизируем настройки цен (вдруг поменяли на другом ПК)
        const resSettings = await fetch(FIREBASE_SETTINGS_URL);
        if (resSettings.ok) {
            const settingsData = await resSettings.json();
            if (settingsData) priceSettings = settingsData;
        }

        const response = await fetch(FIREBASE_QUEUE_URL);
        if (response.ok) {
            const data = await response.json();
            queue = data || [];
            // Сортировка по стоимости
            queue.sort((a, b) => b.price - a.price);
            updateUI();
        }
    } catch (e) {
        console.error("Ошибка синхронизации с базой данных:", e);
    }
}

// Отправка обновлений в Firebase
async function saveToFirebase() {
    queue.sort((a, b) => b.price - a.price);
    updateUI();
    try {
        await fetch(FIREBASE_QUEUE_URL, {
            method: 'PUT',
            body: JSON.stringify(queue)
        });
    } catch (e) {
        console.error("Ошибка сохранения данных:", e);
    }
}

// Обновление элементов интерфейса (Виджета и Админки)
function updateUI() {
    const list = document.getElementById('queueList');
    list.innerHTML = '';
    let total = 0;

    // Считаем общее количество по всей базе данных (включая скрытые танки)
    queue.forEach(tank => {
        total += tank.count;
    });

    // Берем только топ-5 танков для отображения в виджете OBS
    const visibleQueue = queue.slice(0, 5);

    // Отрисовка виджета для OBS
    visibleQueue.forEach((tank, i) => {
        const badge = tank.count > 1 ? `<span class="count"><sup>×</sup>${tank.count}</span>` : '';

        // ДИНАМИЧЕСКОЕ ПРИСВОЕНИЕ КЛАССОВ НА ОСНОВЕ НАСТРОЕК ИЗ FIREBASE
        let priceClass = 'status-low'; // По умолчанию: голубой

        if (tank.price >= priceSettings.medium && tank.price < priceSettings.high) {
            priceClass = 'status-medium'; // Зеленый
        } else if (tank.price >= priceSettings.high && tank.price < priceSettings.epic) {
            priceClass = 'status-high'; // Красный
        } else if (tank.price >= priceSettings.epic) {
            priceClass = 'status-epic'; // Золотой
        }

        list.innerHTML += `
            <li class="queue-item">
                <div class="tank-info">
                    <span class="index">${i + 1}.</span>
                    <span class="name ${priceClass}">${tank.name}${badge}</span>
                </div>
                <span class="price">За ${tank.price}</span>
            </li>`;
    });
    document.getElementById('totalCount').innerText = total;

    // Отрисовка таблицы управления для админа
    if (isAdmin) {
        const tbody = document.getElementById('adminTableBody');
        tbody.innerHTML = '';
        queue.forEach((tank, i) => {
            tbody.innerHTML += `
                <tr>
                    <td style="font-weight:bold;">${tank.name}</td>
                    <td style="color:#ff0055; font-weight:bold;">${tank.price}</td>
                    <td>${tank.count}</td>
                    <td>
                        <button class="btn-action btn-plus-action" onclick="changeCount(${i}, 1)">+1</button>
                        <button class="btn-action" onclick="changeCount(${i}, -1)">-1</button>
                    </td>
                </tr>`;
        });
    }
}

// Добавление новой позиции в очередь
function addTank() {
    const name = document.getElementById('tankName').value.trim();
    const category = document.getElementById('tankCategory').value;

    // Автоматически берем цену из настроек в зависимости от выбранной категории
    let price = priceSettings.low || 150;
    if (category === 'medium') price = priceSettings.medium || 300;
    if (category === 'high') price = priceSettings.high || 600;
    if (category === 'epic') price = priceSettings.epic || 1000;

    const count = parseInt(document.getElementById('tankCount').value) || 1;

    if (!name) return alert('Заполните название танка!');

    const existing = queue.find(t => t.name === name && t.price === price);
    if (existing) {
        existing.count += count;
    } else {
        queue.push({ name, price, count });
    }

    // Сброс полей ввода
    document.getElementById('tankName').value = '';
    document.getElementById('tankCount').value = '1';
    saveToFirebase();
}

// Изменение количества (+1 / -1)
function changeCount(index, amount) {
    queue[index].count += amount;
    if (queue[index].count <= 0) {
        queue.splice(index, 1);
    }
    saveToFirebase();
}

// Сначала загружаем настройки цен, затем запускаем ежесекундную синхронизацию
async function init() {
    await loadSettings();
    setInterval(listenToFirebase, 1000);
    listenToFirebase();
}

init();