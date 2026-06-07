// ⚠️ НЕ ЗАБУДЬТЕ ВСТАВИТЬ СЮДА ВАШУ ССЫЛКУ ИЗ FIREBASE
const FIREBASE_DB_URL = "https://tankizakaz-e9dc7-default-rtdb.europe-west1.firebasedatabase.app/queue.json";

let queue = [];
const isAdmin = new URLSearchParams(window.location.search).get('admin') === '1';

// Если мы зашли как админ — показываем панель управления
if (isAdmin) {
    document.getElementById('admin-panel').style.display = 'block';
    document.body.style.background = '#090a0c'; // Темный фон для удобства администрирования
}

// Получение данных из базы в реальном времени
async function listenToFirebase() {
    try {
        const response = await fetch(FIREBASE_DB_URL);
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
        await fetch(FIREBASE_DB_URL, {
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

    // Отрисовка виджета для OBS (максимум 5 строк)
    visibleQueue.forEach((tank, i) => {
        const badge = tank.count > 1 ? `<span class="count"><sup>×</sup>${tank.count}</span>` : '';

        // РАСПРЕДЕЛЕНИЕ КЛАССОВ В ЗАВИСИМОСТИ ОТ НАСТРОЕК ЦЕН СТРИМЕРА
        let priceClass = 'status-low'; // По умолчанию: бой в порядке очереди (150-299)

        if (tank.price >= 300 && tank.price < 600) {
            priceClass = 'status-medium'; // Вне очереди (300-599)
        } else if (tank.price >= 600 && tank.price < 1000) {
            priceClass = 'status-high'; // Супер вне очереди (600-999)
        } else if (tank.price >= 1000) {
            priceClass = 'status-epic'; // Супер заказ / Эксклюзив (1000+)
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

    // Отрисовка таблицы управления для админа (ЗДЕСЬ ВСЕГДА ВЕСЬ СПИСОК)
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
    const price = parseInt(document.getElementById('tankPrice').value);
    const count = parseInt(document.getElementById('tankCount').value) || 1;

    if (!name || !price) return alert('Заполните название танка и его стоимость!');

    const existing = queue.find(t => t.name === name && t.price === price);
    if (existing) {
        existing.count += count;
    } else {
        queue.push({ name, price, count });
    }

    // Сброс полей ввода
    document.getElementById('tankName').value = '';
    document.getElementById('tankPrice').value = '';
    document.getElementById('tankCount').value = '1';
    saveToFirebase();
}

// Изменение количества (+1 / -1)
function changeCount(index, amount) {
    queue[index].count += amount;
    if (queue[index].count <= 0) {
        queue.splice(index, 1); // Удаляем танк из массива, если количество стало 0
    }
    saveToFirebase();
}

// Запускаем ежесекундную проверку обновлений
setInterval(listenToFirebase, 1000);
listenToFirebase();