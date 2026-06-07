// КОНФИГУРАЦИЯ FIREBASE (Заполните своими данными!)
const firebaseConfig = {
    apiKey: "AIzaSyB6orlc-3-itHqiIYY39enSMg8cmYnBiA8",
    authDomain: "tankizakaz-e9dc7.firebaseapp.com",
    databaseURL: "https://tankizakaz-e9dc7-default-rtdb.europe-west1.firebasedatabase.app",
    projectId: "tankizakaz-e9dc7",
    storageBucket: "tankizakaz-e9dc7.appspot.com",
    messagingSenderId: "327072854413",
    appId: "1:327072854413:web:23ccd2524f431f1dca0dc4"
};

// Инициализируем Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let queue = [];
let priceSettings = { low: 150, medium: 300, high: 600, epic: 1000 };

// Переменная для хранения введенного пароля
let adminPassword = localStorage.getItem('tankAdminPassword') || '';
const isAdminMode = new URLSearchParams(window.location.search).get('admin') === '1';

// Проверка пароля: пробуем прочитать секретную папку, куда посторонним доступ закрыт правилами
async function verifyPassword(pass) {
    if (!pass) return false;
    try {
        const snapshot = await db.ref('secret_key').once('value');
        const savedKey = snapshot.val();

        if (savedKey === null) {
            await db.ref('secret_key').set(pass);
            return true;
        }

        return savedKey === pass;
    } catch (e) {
        return false;
    }
}

// Проверка авторизации админа при загрузке страницы
async function checkAuth() {
    if (!isAdminMode) {
        startWebSocketListening();
        return;
    }

    if (adminPassword) {
        const isValid = await verifyPassword(adminPassword);
        if (isValid) {
            showAdminPanels();
            startWebSocketListening();
        } else {
            localStorage.removeItem('tankAdminPassword');
            adminPassword = '';
            showLoginForm();
        }
    } else {
        showLoginForm();
    }
}

// Кнопка "Войти"
async function loginAdmin() {
    const pass = document.getElementById('adminPasswordInput').value.trim();
    if (!pass) return alert("Введите пароль!");

    const loginBtn = document.querySelector("#login-form button");
    loginBtn.innerText = "Проверка...";
    loginBtn.disabled = true;

    const isValid = await verifyPassword(pass);

    loginBtn.innerText = "Войти";
    loginBtn.disabled = false;

    if (isValid) {
        adminPassword = pass;
        localStorage.setItem('tankAdminPassword', pass);
        showAdminPanels();
        startWebSocketListening();
        alert("Вход успешно выполнен!");
    } else {
        localStorage.removeItem('tankAdminPassword');
        adminPassword = '';
        alert("❌ Доступ отклонен: Введен неверный пароль администратора!");
    }
}

// Кнопка "Выйти"
function logoutAdmin() {
    localStorage.removeItem('tankAdminPassword');
    adminPassword = '';
    location.reload();
}

function showAdminPanels() {
    document.getElementById('admin-panel').style.display = 'block';
    document.getElementById('settings-panel').style.display = 'block';
    document.getElementById('login-form').style.display = 'none';
    document.body.style.background = '#090a0c';
}

function showLoginForm() {
    document.getElementById('admin-panel').style.display = 'none';
    document.getElementById('settings-panel').style.display = 'none';
    document.getElementById('login-form').style.display = 'block';
    document.body.style.background = '#090a0c';
}

// ВЕБ-СОКЕТЫ: Слушаем изменения в реальном времени
function startWebSocketListening() {
    db.ref('settings').on('value', (snapshot) => {
        const data = snapshot.val();
        if (data) {
            priceSettings = data;
            if (adminPassword && isAdminMode) {
                document.getElementById('setLow').value = priceSettings.low || 150;
                document.getElementById('setMedium').value = priceSettings.medium || 300;
                document.getElementById('setHigh').value = priceSettings.high || 600;
                document.getElementById('setEpic').value = priceSettings.epic || 1000;
            }
            updateUI();
        }
    });

    db.ref('queue').on('value', (snapshot) => {
        queue = snapshot.val() || [];
        queue.sort((a, b) => b.price - a.price);
        updateUI();
    });
}

// Сохранение настроек цен
function saveSettings() {
    if (!adminPassword) return alert("Вы не авторизованы!");

    const low = parseInt(document.getElementById('setLow').value) || 150;
    const medium = parseInt(document.getElementById('setMedium').value) || 300;
    const high = parseInt(document.getElementById('setHigh').value) || 600;
    const epic = parseInt(document.getElementById('setEpic').value) || 1000;

    const newSettings = { low, medium, high, epic };

    db.ref('settings').set(newSettings, (error) => {
        if (error) {
            alert("Ошибка сохранения! Проверьте пароль.");
        } else {
            alert("Цены успешно обновлены в облаке!");
        }
    });
}

// ДОБАВЛЕНИЕ ТАНКА (Через безопасную транзакцию)
function addTank() {
    if (isAdminMode && !adminPassword) return alert("Ошибка авторизации!");

    const name = document.getElementById('tankName').value.trim();
    const category = document.getElementById('tankCategory').value;
    const count = parseInt(document.getElementById('tankCount').value) || 1;

    if (!name) return alert('Заполните название танка!');

    let price = priceSettings.low || 150;
    if (category === 'medium') price = priceSettings.medium || 300;
    if (category === 'high') price = priceSettings.high || 600;
    if (category === 'epic') price = priceSettings.epic || 1000;

    db.ref('queue').transaction((currentQueue) => {
        currentQueue = currentQueue || [];

        const existing = currentQueue.find(t => t.name === name && t.price === price);
        if (existing) {
            existing.count += count;
        } else {
            currentQueue.push({ name, price, count });
        }

        return currentQueue;
    }, (error) => {
        if (error) alert("Ошибка транзакции! Доступ заблокирован.");
    });

    document.getElementById('tankName').value = '';
    document.getElementById('tankCount').value = '1';
}

// ИЗМЕНЕНИЕ КОЛИЧЕСТВА (+1 / -1) — ИСПРАВЛЕНО (Ищем по имени и цене, а не по индексам!)
function changeCount(tankName, tankPrice, amount) {
    if (!adminPassword) return;

    db.ref('queue').transaction((currentQueue) => {
        if (!currentQueue) return currentQueue;

        // Находим танк внутри базы данных по его точному имени и цене
        const targetTankIndex = currentQueue.findIndex(t => t.name === tankName && t.price === tankPrice);

        if (targetTankIndex !== -1) {
            currentQueue[targetTankIndex].count += amount;

            // Если количество упало до 0 — удаляем его из базы
            if (currentQueue[targetTankIndex].count <= 0) {
                currentQueue.splice(targetTankIndex, 1);
            }
        }
        return currentQueue;
    }, (error) => {
        if (error) console.error("Ошибка изменения количества:", error);
    });
}

// Отрисовка интерфейса виджета
function updateUI() {
    const list = document.getElementById('queueList');
    if (list) {
        list.innerHTML = '';
        const visibleQueue = queue.slice(0, 5);

        visibleQueue.forEach((tank, i) => {
            const badge = tank.count > 1 ? `<span class="count">x${tank.count}</span>` : '';
            let priceClass = 'status-low';

            if (tank.price >= priceSettings.medium && tank.price < priceSettings.high) {
                priceClass = 'status-medium';
            } else if (tank.price >= priceSettings.high && tank.price < priceSettings.epic) {
                priceClass = 'status-high';
            } else if (tank.price >= priceSettings.epic) {
                priceClass = 'status-epic';
            }

            list.innerHTML += `
                <li class="queue-item">
                    <div class="tank-info">
                        <span class="index">${i + 1}.</span>
                        <div class="name ${priceClass}">
                            <span class="name-text" title="${tank.name}">${tank.name}</span>
                            ${badge}
                        </div>
                    </div>
                    <span class="price">За ${tank.price}</span>
                </li>`;
        });
    }

    const totalCountEl = document.getElementById('totalCount');
    if (totalCountEl) {
        let total = 0;
        queue.forEach(tank => { total += tank.count; });
        totalCountEl.innerText = total;
    }

    if (adminPassword && isAdminMode) {
        const tbody = document.getElementById('adminTableBody');
        if (tbody) {
            tbody.innerHTML = '';
            queue.forEach((tank) => {
                // Экранируем кавычки в имени танка, чтобы HTML не ломался
                const safeName = tank.name.replace(/'/g, "\\'").replace(/"/g, '&quot;');

                tbody.innerHTML += `
                    <tr>
                        <td style="font-weight:bold;">${tank.name}</td>
                        <td style="color:#ff0055; font-weight:bold;">${tank.price}</td>
                        <td>${tank.count}</td>
                        <td>
                            <button class="btn-action btn-plus-action" onclick="changeCount('${safeName}', ${tank.price}, 1)">+1</button>
                            <button class="btn-action" onclick="changeCount('${safeName}', ${tank.price}, -1)">-1</button>
                        </td>
                    </tr>`;
            });
        }
    }
}

// Старт
checkAuth();