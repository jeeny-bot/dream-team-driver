document.addEventListener('DOMContentLoaded', () => {
    // Set Current Date
    const dateElement = document.getElementById('currentDate');
    const todayObj = new Date();
    dateElement.textContent = `${todayObj.getFullYear()}. ${String(todayObj.getMonth() + 1).padStart(2, '0')}. ${String(todayObj.getDate()).padStart(2, '0')}`;

    // Common Chart Configuration
    Chart.defaults.color = '#94a3b8';
    Chart.defaults.font.family = "'Pretendard', sans-serif";

    // ----------------------------------------------------
    // STATE MANAGEMENT (localStorage)
    // ----------------------------------------------------
    const STORAGE_KEY = 'driver_dashboard_data';
    let appData = {
        drives: [], // Array of drive objects
        settings: {
            dailyTarget: 0,
            workingDays: 25,
            name: "",
            birthDate: "",
            subscriptions: []
        }
    };

    const loadData = () => {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            try {
                appData = JSON.parse(stored);
                if (!appData.settings) appData.settings = { dailyTarget: 0, workingDays: 25, subscriptions: [] };
                // Fallback for older data with daysOff
                if (appData.settings.workingDays === undefined) {
                    appData.settings.workingDays = Math.max(1, 30 - (appData.settings.daysOff || 0));
                }
                // Migration for subscriptions if it was saved as a string or undefined
                if (!Array.isArray(appData.settings.subscriptions)) {
                    appData.settings.subscriptions = [];
                }
            } catch (e) {
                console.error("Failed to parse local storage", e);
            }
        }
    };

    const saveData = () => {
        // Keep only up to 1 year of records (approx)
        const oneYearAgo = new Date();
        oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
        appData.drives = appData.drives.filter(d => new Date(d.dateTime) >= oneYearAgo);
        
        localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    };

    loadData();

    // ----------------------------------------------------
    // HELPERS
    // ----------------------------------------------------
    const isSameDay = (d1, d2) => {
        return d1.getFullYear() === d2.getFullYear() &&
               d1.getMonth() === d2.getMonth() &&
               d1.getDate() === d2.getDate();
    };

    const isSameMonth = (d1, d2) => {
        return d1.getFullYear() === d2.getFullYear() &&
               d1.getMonth() === d2.getMonth();
    };

    const getDaysInCurrentMonth = () => {
        const d = new Date();
        return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    };

    const updateSidebarInfo = () => {
        const nameEl = document.getElementById('sidebarUserName');
        const avatarEl = document.getElementById('sidebarUserAvatar');
        
        const name = appData.settings.name || '김대리';
        nameEl.textContent = `${name} 기사님`;
        
        // Update avatar URL with the name
        avatarEl.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=3b82f6&color=fff`;
    };

    let programChartInst = null;
    let corpChartInst = null;

    // ----------------------------------------------------
    // RENDER LOGIC
    // ----------------------------------------------------
    const renderDashboard = () => {
        updateSidebarInfo();

        const now = new Date();
        const yesterday = new Date(now);
        yesterday.setDate(now.getDate() - 1);
        
        // Accumulators for Today
        let todayRev = 0, todayFee = 0;
        let todayDon = 0, todayIns = 0, todayMeal = 0, todayTrans = 0, todayOther = 0;
        let todayCount = 0;

        // Accumulators for Yesterday
        let yesterdayRev = 0;

        // Accumulators for Month
        let monthRev = 0, monthFee = 0;
        let monthDon = 0, monthIns = 0, monthMeal = 0, monthTrans = 0, monthOther = 0;
        let monthCount = 0;

        // Program and Corp counts for Charts
        const programRev = {};
        const corpCounts = {};

        // Process all drives
        // Sort descending by date
        const sortedDrives = [...appData.drives].sort((a, b) => new Date(b.dateTime) - new Date(a.dateTime));
        
        const tbody = document.getElementById('recentDrivesTable');
        tbody.innerHTML = '';

        sortedDrives.forEach((drive, index) => {
            const driveDate = new Date(drive.dateTime);
            const isToday = isSameDay(driveDate, now);
            const isYesterday = isSameDay(driveDate, yesterday);
            const isMonth = isSameMonth(driveDate, now);

            if (isToday) {
                todayRev += drive.fare;
                todayFee += drive.fee;
                todayDon += drive.donation;
                todayIns += drive.insurance;
                todayMeal += drive.meals;
                todayTrans += drive.transport;
                todayOther += drive.other;
                todayCount++;
            }

            if (isYesterday) {
                yesterdayRev += drive.fare;
            }

            if (isMonth) {
                monthRev += drive.fare;
                monthFee += drive.fee;
                monthDon += drive.donation;
                monthIns += drive.insurance;
                monthMeal += drive.meals;
                monthTrans += drive.transport;
                monthOther += drive.other;
                monthCount++;

                // Chart data (only for this month) - Revenue based
                const pName = drive.program || '기타';
                if (!programRev[pName]) programRev[pName] = 0;
                programRev[pName] += drive.fare;

                if (drive.callType === '법인콜') {
                    const cName = drive.corpName || '미상';
                    corpCounts[cName] = (corpCounts[cName] || 0) + 1;
                } else {
                    corpCounts['일반콜'] = (corpCounts['일반콜'] || 0) + 1;
                }
            }

            // Render top 10 to table
            if (index < 10) {
                const timeStr = `${String(driveDate.getHours()).padStart(2, '0')}:${String(driveDate.getMinutes()).padStart(2, '0')}`;
                let typeStr = drive.callType;
                if (drive.callType === '법인콜') typeStr = `법인콜 (${drive.corpName})`;

                const tr = document.createElement('tr');
                tr.innerHTML = `
                    <td>${driveDate.getMonth()+1}/${driveDate.getDate()} ${timeStr}</td>
                    <td><strong>${drive.origin || '-'}</strong></td>
                    <td><strong>${drive.destination || '-'}</strong></td>
                    <td><span class="status-badge ${drive.callType === '법인콜' ? 'status-progress' : 'status-completed'}">${typeStr}</span></td>
                    <td>${drive.program}</td>
                    <td>₩${drive.fare.toLocaleString()}</td>
                `;
                tbody.appendChild(tr);
            }
        });

        // 1. Update Summary Cards
        document.getElementById('summaryTodayRev').textContent = `₩${todayRev.toLocaleString()}`;
        document.getElementById('yesterdayTrend').textContent = `어제 ₩${yesterdayRev.toLocaleString()}`;
        document.getElementById('summaryMonthRev').textContent = `₩${monthRev.toLocaleString()}`;

        const workingDays = appData.settings.workingDays || 25;
        const targetRev = appData.settings.dailyTarget * workingDays;
        
        document.getElementById('summaryTargetRev').textContent = `₩${targetRev.toLocaleString()}`;
        document.getElementById('summaryTargetDaysInfo').textContent = `영업 ${workingDays}일 기준`;

        let rate = 0;
        if (targetRev > 0) rate = Math.round((monthRev / targetRev) * 100);
        
        const rateEl = document.getElementById('summaryTargetRate');
        const rateTrendEl = document.getElementById('summaryTargetRateTrend');
        rateEl.textContent = `${rate}%`;
        
        if (targetRev === 0) {
            rateTrendEl.textContent = '목표 미설정';
            rateTrendEl.className = 'trend neutral';
        } else if (rate >= 100) {
            rateTrendEl.textContent = '목표 달성! 🎉';
            rateTrendEl.className = 'trend positive';
        } else if (rate >= 80) {
            rateTrendEl.textContent = '순항중 🚀';
            rateTrendEl.className = 'trend positive';
        } else if (rate >= 50) {
            rateTrendEl.textContent = '절반 돌파! 💪';
            rateTrendEl.className = 'trend neutral';
        } else {
            rateTrendEl.textContent = '조금 더 파이팅! 🔥';
            rateTrendEl.className = 'trend negative';
        }

        // 2. Compute Today Profit (kept for Performance Modal)
        const todayGross = todayRev - todayFee;
        const todayExp = todayDon + todayIns + todayMeal + todayTrans + todayOther;
        const todayNet = todayGross - todayExp;

        // 3. Update Performance Modal Data
        document.getElementById('perfTodayRev').textContent = `₩${todayRev.toLocaleString()}`;
        document.getElementById('perfTodayFee').textContent = `-₩${todayFee.toLocaleString()}`;
        document.getElementById('perfTodayGross').textContent = `₩${todayGross.toLocaleString()}`;
        document.getElementById('perfTodayDonation').textContent = `-₩${todayDon.toLocaleString()}`;
        document.getElementById('perfTodayInsurance').textContent = `-₩${todayIns.toLocaleString()}`;
        document.getElementById('perfTodayMeals').textContent = `-₩${todayMeal.toLocaleString()}`;
        document.getElementById('perfTodayTransport').textContent = `-₩${todayTrans.toLocaleString()}`;
        document.getElementById('perfTodayOther').textContent = `-₩${todayOther.toLocaleString()}`;
        document.getElementById('perfTodayNet').textContent = `₩${todayNet.toLocaleString()}`;

        const monthGross = monthRev - monthFee;
        const monthExp = monthDon + monthIns + monthMeal + monthTrans + monthOther;
        const monthNet = monthGross - monthExp;

        document.getElementById('perfMonthRev').textContent = `₩${monthRev.toLocaleString()}`;
        document.getElementById('perfMonthFee').textContent = `-₩${monthFee.toLocaleString()}`;
        document.getElementById('perfMonthGross').textContent = `₩${monthGross.toLocaleString()}`;
        document.getElementById('perfMonthDonation').textContent = `-₩${monthDon.toLocaleString()}`;
        document.getElementById('perfMonthInsurance').textContent = `-₩${monthIns.toLocaleString()}`;
        document.getElementById('perfMonthMeals').textContent = `-₩${monthMeal.toLocaleString()}`;
        document.getElementById('perfMonthTransport').textContent = `-₩${monthTrans.toLocaleString()}`;
        document.getElementById('perfMonthOther').textContent = `-₩${monthOther.toLocaleString()}`;
        document.getElementById('perfMonthNet').textContent = `₩${monthNet.toLocaleString()}`;

        // 4. Render Charts
        if (programChartInst) programChartInst.destroy();
        const pCtx = document.getElementById('programChart').getContext('2d');
        const pLabels = Object.keys(programRev);
        const pData = Object.values(programRev);
        // Default colors
        const colors = ['#3b82f6', '#8b5cf6', '#10b981', '#f59e0b', '#64748b', '#ef4444', '#ec4899', '#0ea5e9', '#14b8a6', '#f43f5e'];
        
        programChartInst = new Chart(pCtx, {
            type: 'doughnut',
            data: {
                labels: pLabels.length > 0 ? pLabels : ['데이터 없음'],
                datasets: [{
                    data: pData.length > 0 ? pData : [1],
                    backgroundColor: pLabels.length > 0 ? colors.slice(0, pLabels.length) : ['#334155'],
                    borderWidth: 0, hoverOffset: 4
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false, cutout: '70%',
                plugins: {
                    legend: { position: 'right', labels: { color: '#f8fafc', usePointStyle: true } }
                }
            }
        });

        if (corpChartInst) corpChartInst.destroy();
        const cCtx = document.getElementById('corpChart').getContext('2d');
        corpChartInst = new Chart(cCtx, {
            type: 'bar',
            data: {
                labels: Object.keys(corpCounts).length > 0 ? Object.keys(corpCounts) : ['데이터 없음'],
                datasets: [{
                    label: '콜 수',
                    data: Object.keys(corpCounts).length > 0 ? Object.values(corpCounts) : [0],
                    backgroundColor: 'rgba(59, 130, 246, 0.8)',
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { stepSize: 1 } },
                    x: { grid: { display: false } }
                }
            }
        });
    };

    renderDashboard();

    // ----------------------------------------------------
    // ADD DRIVE LOGIC
    // ----------------------------------------------------
    const addDriveBtn = document.querySelector('header .action-btn.primary');
    const entryModal = document.getElementById('entryModal');
    const driveEntryForm = document.getElementById('driveEntryForm');
    const corpNameGroup = document.getElementById('corpNameGroup');

    addDriveBtn.addEventListener('click', () => {
        const now = new Date();
        now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
        const iso = now.toISOString();
        document.getElementById('driveDate').value = iso.slice(0, 10);
        document.getElementById('driveTime').value = iso.slice(11, 16);
        entryModal.classList.add('active');
    });

    const closeEntryModal = () => {
        entryModal.classList.remove('active');
        driveEntryForm.reset();
        corpNameGroup.style.display = 'none';
    };

    document.getElementById('closeModalBtn').addEventListener('click', closeEntryModal);
    document.getElementById('cancelBtn').addEventListener('click', closeEntryModal);

    document.getElementById('driveFare').addEventListener('input', (e) => {
        document.getElementById('driveFee').value = Math.floor((parseInt(e.target.value) || 0) * 0.2);
    });

    document.getElementById('callType').addEventListener('change', (e) => {
        if (e.target.value === '법인콜') {
            corpNameGroup.style.display = 'flex';
            document.getElementById('corpName').required = true;
        } else {
            corpNameGroup.style.display = 'none';
            document.getElementById('corpName').required = false;
        }
    });

    driveEntryForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fare = parseInt(document.getElementById('driveFare').value) || 0;
        
        const newDrive = {
            id: Date.now().toString(),
            dateTime: document.getElementById('driveDate').value + 'T' + document.getElementById('driveTime').value,
            origin: document.getElementById('driveOrigin').value.trim(),
            destination: document.getElementById('driveDestination').value.trim(),
            fare: fare,
            fee: Math.floor(fare * 0.2),
            program: document.getElementById('programName').value,
            callType: document.getElementById('callType').value,
            corpName: document.getElementById('corpName').value || '',
            donation: parseInt(document.getElementById('expenseDonation').value) || 0,
            insurance: parseInt(document.getElementById('expenseInsurance').value) || 0,
            meals: parseInt(document.getElementById('expenseMeals').value) || 0,
            transport: parseInt(document.getElementById('expenseTransport').value) || 0,
            other: parseInt(document.getElementById('expenseOther').value) || 0
        };

        appData.drives.push(newDrive);
        saveData();
        renderDashboard();
        closeEntryModal();
    });

    // ----------------------------------------------------
    // TARGET SETTINGS LOGIC
    // ----------------------------------------------------
    const targetModal = document.getElementById('targetModal');
    const targetEntryForm = document.getElementById('targetEntryForm');
    
    const updateTargetPreview = () => {
        const daily = parseInt(document.getElementById('dailyTarget').value) || 0;
        const workingDays = parseInt(document.getElementById('workingDays').value) || 0;
        const targetRev = daily * workingDays;
        document.getElementById('calcMonthlyTarget').value = `₩${targetRev.toLocaleString()}`;
        document.getElementById('calcMonthlyNetTarget').value = `₩${Math.round(targetRev * 0.63).toLocaleString()}`;
    };

    document.getElementById('openTargetSettingsBtn').addEventListener('click', () => {
        document.getElementById('dailyTarget').value = appData.settings.dailyTarget || 0;
        document.getElementById('workingDays').value = appData.settings.workingDays || 25;
        updateTargetPreview();
        targetModal.classList.add('active');
    });

    const closeTargetModal = () => targetModal.classList.remove('active');
    document.getElementById('closeTargetModalBtn').addEventListener('click', closeTargetModal);
    document.getElementById('cancelTargetBtn').addEventListener('click', closeTargetModal);

    document.getElementById('dailyTarget').addEventListener('input', updateTargetPreview);
    document.getElementById('workingDays').addEventListener('input', updateTargetPreview);

    targetEntryForm.addEventListener('submit', (e) => {
        e.preventDefault();
        appData.settings.dailyTarget = parseInt(document.getElementById('dailyTarget').value) || 0;
        appData.settings.workingDays = parseInt(document.getElementById('workingDays').value) || 0;
        saveData();
        renderDashboard();
        closeTargetModal();
    });

    // ----------------------------------------------------
    // MODAL BEHAVIORS (Click outside to close)
    // ----------------------------------------------------
    document.querySelectorAll('.modal-overlay').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                modal.classList.remove('active');
            }
        });
    });

    // ----------------------------------------------------
    // HISTORY MODAL LOGIC (Card clicks)
    // ----------------------------------------------------
    const historyModal = document.getElementById('historyModal');
    const historyTableBody = document.getElementById('historyTableBody');
    const historyTableHead = document.getElementById('historyTableHead');
    const historyModalTitle = document.getElementById('historyModalTitle');

    document.querySelectorAll('.clickable-card').forEach(card => {
        card.addEventListener('click', () => {
            const type = card.getAttribute('data-history');
            historyTableBody.innerHTML = '';

            // Group drives dynamically
            if (type === 'daily') {
                historyModalTitle.textContent = '날짜별 매출 내역';
                historyTableHead.innerHTML = `<tr><th>날짜</th><th>운행 횟수</th><th>총 매출액</th><th>총 지출</th><th>순수익</th></tr>`;
                
                const grouped = {};
                appData.drives.forEach(d => {
                    const dateStr = d.dateTime.split('T')[0];
                    if(!grouped[dateStr]) grouped[dateStr] = { count: 0, rev: 0, exp: 0 };
                    grouped[dateStr].count++;
                    grouped[dateStr].rev += d.fare;
                    grouped[dateStr].exp += (d.fee + d.donation + d.insurance + d.meals + d.transport + d.other);
                });

                Object.keys(grouped).sort().reverse().forEach(date => {
                    const g = grouped[date];
                    const net = g.rev - g.exp;
                    historyTableBody.innerHTML += `
                        <tr>
                            <td><strong>${date}</strong></td>
                            <td>${g.count}회</td>
                            <td>₩${g.rev.toLocaleString()}</td>
                            <td><span class="text-red">-₩${g.exp.toLocaleString()}</span></td>
                            <td><span class="text-green">₩${net.toLocaleString()}</span></td>
                        </tr>
                    `;
                });
                if(Object.keys(grouped).length === 0) {
                    historyTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;">데이터가 없습니다.</td></tr>`;
                }
            } else if (type === 'monthly') {
                historyModalTitle.textContent = '월별 매출 내역';
                historyTableHead.innerHTML = `<tr><th>월</th><th>운행 횟수</th><th>총 매출액</th><th>총 지출</th><th>순수익</th></tr>`;
                
                const grouped = {};
                appData.drives.forEach(d => {
                    const monthStr = d.dateTime.substring(0, 7); // YYYY-MM
                    if(!grouped[monthStr]) grouped[monthStr] = { count: 0, rev: 0, exp: 0 };
                    grouped[monthStr].count++;
                    grouped[monthStr].rev += d.fare;
                    grouped[monthStr].exp += (d.fee + d.donation + d.insurance + d.meals + d.transport + d.other);
                });

                Object.keys(grouped).sort().reverse().forEach(month => {
                    const g = grouped[month];
                    const net = g.rev - g.exp;
                    historyTableBody.innerHTML += `
                        <tr>
                            <td><strong>${month}</strong></td>
                            <td>${g.count}회</td>
                            <td>₩${g.rev.toLocaleString()}</td>
                            <td><span class="text-red">-₩${g.exp.toLocaleString()}</span></td>
                            <td><span class="text-green">₩${net.toLocaleString()}</span></td>
                        </tr>
                    `;
                });
                if(Object.keys(grouped).length === 0) {
                    historyTableBody.innerHTML = `<tr><td colspan="5" style="text-align:center;">데이터가 없습니다.</td></tr>`;
                }
            }
            historyModal.classList.add('active');
        });
    });

    document.getElementById('closeHistoryModalBtn').addEventListener('click', () => historyModal.classList.remove('active'));

    // ----------------------------------------------------
    // PERFORMANCE MODAL LOGIC (Sidebar click)
    // ----------------------------------------------------
    document.getElementById('navRevenueProfit').addEventListener('click', (e) => {
        e.preventDefault();
        document.getElementById('performanceModal').classList.add('active');
    });
    document.getElementById('closePerformanceModalBtn').addEventListener('click', () => {
        document.getElementById('performanceModal').classList.remove('active');
    });

    // ----------------------------------------------------
    // PROFILE SETTINGS & STATUS MODAL LOGIC
    // ----------------------------------------------------
    const profileModal = document.getElementById('profileSettingsModal');
    const statusModal = document.getElementById('statusModal');

    // Open Profile settings
    const renderProfileSubscriptions = () => {
        const listDiv = document.getElementById('profileSubscriptionsList');
        listDiv.innerHTML = '';
        
        if (appData.settings.subscriptions.length === 0) {
            listDiv.innerHTML = '<div style="color:var(--text-secondary); text-align:center; padding:10px;">등록된 가입 정보가 없습니다.</div>';
            return;
        }

        appData.settings.subscriptions.forEach((sub, index) => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex; justify-content:space-between; align-items:center; padding:10px 16px; background:var(--card-bg); border-radius:8px; border:1px solid var(--card-border);';
            
            row.innerHTML = `
                <div>
                    <strong style="color:var(--accent-blue); margin-right:10px;">${sub.program}</strong>
                    <span style="color:var(--text-primary);">${sub.corp}</span>
                </div>
                <button type="button" class="action-btn" style="padding:4px 8px; color:var(--accent-red); border-color:var(--accent-red); background:transparent;" data-index="${index}">삭제</button>
            `;

            row.querySelector('button').addEventListener('click', (e) => {
                const idx = parseInt(e.target.getAttribute('data-index'));
                appData.settings.subscriptions.splice(idx, 1);
                saveData();
                renderProfileSubscriptions();
            });

            listDiv.appendChild(row);
        });
    };

    document.getElementById('openProfileSettingsBtn').addEventListener('click', () => {
        document.getElementById('profProgInput').value = '';
        document.getElementById('profCorpInput').value = '';
        document.getElementById('profNameInput').value = appData.settings.name || '';
        document.getElementById('profBirthInput').value = appData.settings.birthDate || '';
        renderProfileSubscriptions();
        profileModal.classList.add('active');
    });

    const closeProfileModal = () => profileModal.classList.remove('active');
    document.getElementById('closeProfileSettingsBtn').addEventListener('click', closeProfileModal);
    document.getElementById('closeProfileBtn').addEventListener('click', closeProfileModal);

    // Save Personal Info
    document.getElementById('savePersonalInfoBtn').addEventListener('click', () => {
        appData.settings.name = document.getElementById('profNameInput').value.trim();
        appData.settings.birthDate = document.getElementById('profBirthInput').value;
        saveData();
        updateSidebarInfo();
        alert('인적사항이 저장되었습니다.');
    });

    // Add Subscription
    const addSubscription = () => {
        const prog = document.getElementById('profProgInput').value.trim();
        const corp = document.getElementById('profCorpInput').value.trim();
        
        if (!prog || !corp) {
            alert('프로그램명과 법인명을 모두 입력해주세요.');
            return;
        }

        appData.settings.subscriptions.push({ program: prog, corp: corp });
        saveData();
        
        document.getElementById('profProgInput').value = '';
        document.getElementById('profCorpInput').value = '';
        renderProfileSubscriptions();
        document.getElementById('profProgInput').focus();
    };

    document.getElementById('addProfileSubBtn').addEventListener('click', addSubscription);

    document.getElementById('profProgInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addSubscription();
    });
    document.getElementById('profCorpInput').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') addSubscription();
    });

    // Open My Status
    document.getElementById('navMyStatus').addEventListener('click', (e) => {
        e.preventDefault();
        
        const subs = appData.settings.subscriptions;
        let subsHtml = '';
        
        if (subs && subs.length > 0) {
            subsHtml = subs.map(sub => {
                return `
                    <div style="display:flex; justify-content:space-between; align-items:center; padding:12px 16px; background:rgba(255,255,255,0.03); border-radius:8px; border:1px solid var(--card-border);">
                        <strong style="color:var(--accent-blue); font-size:1.1rem;">${sub.program}</strong>
                        <span style="color:var(--text-primary); font-weight:500;">${sub.corp}</span>
                    </div>
                `;
            }).join('');
        } else {
            subsHtml = '<div style="color:var(--text-secondary);">등록된 가입 정보가 없습니다.</div>';
        }

        document.getElementById('statusSubscriptionsList').innerHTML = subsHtml;
        statusModal.classList.add('active');
    });

    document.getElementById('closeStatusModalBtn').addEventListener('click', () => {
        statusModal.classList.remove('active');
    });

    // ----------------------------------------------------
    // STATS MODALS LOGIC (Program & Corp)
    // ----------------------------------------------------
    const programStatsModal = document.getElementById('programStatsModal');
    const corpStatsModal = document.getElementById('corpStatsModal');

    document.getElementById('navProgramStats').addEventListener('click', (e) => {
        e.preventDefault();
        
        const grouped = {};
        appData.drives.forEach(d => {
            const p = d.program || '기타';
            if (!grouped[p]) grouped[p] = { count: 0, rev: 0, fee: 0 };
            grouped[p].count++;
            grouped[p].rev += d.fare;
            grouped[p].fee += d.fee;
        });

        const tbody = document.getElementById('programStatsTableBody');
        tbody.innerHTML = '';

        Object.keys(grouped).sort((a, b) => grouped[b].rev - grouped[a].rev).forEach(prog => {
            const g = grouped[prog];
            const net = g.rev - g.fee;
            tbody.innerHTML += `
                <tr>
                    <td><strong>${prog}</strong></td>
                    <td>${g.count}회</td>
                    <td>₩${g.rev.toLocaleString()}</td>
                    <td><span class="text-red">-₩${g.fee.toLocaleString()}</span></td>
                    <td><span class="text-green">₩${net.toLocaleString()}</span></td>
                </tr>
            `;
        });

        if (Object.keys(grouped).length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">데이터가 없습니다.</td></tr>`;
        }

        programStatsModal.classList.add('active');
    });

    document.getElementById('closeProgramStatsBtn').addEventListener('click', () => {
        programStatsModal.classList.remove('active');
    });

    document.getElementById('navCorpStats').addEventListener('click', (e) => {
        e.preventDefault();
        
        const grouped = {};
        appData.drives.forEach(d => {
            if (d.callType === '법인콜') {
                const c = d.corpName || '미상';
                if (!grouped[c]) grouped[c] = { count: 0, rev: 0, fee: 0 };
                grouped[c].count++;
                grouped[c].rev += d.fare;
                grouped[c].fee += d.fee;
            }
        });

        const tbody = document.getElementById('corpStatsTableBody');
        tbody.innerHTML = '';

        Object.keys(grouped).sort((a, b) => grouped[b].rev - grouped[a].rev).forEach(corp => {
            const g = grouped[corp];
            const net = g.rev - g.fee;
            tbody.innerHTML += `
                <tr>
                    <td><strong>${corp}</strong></td>
                    <td>${g.count}회</td>
                    <td>₩${g.rev.toLocaleString()}</td>
                    <td><span class="text-red">-₩${g.fee.toLocaleString()}</span></td>
                    <td><span class="text-green">₩${net.toLocaleString()}</span></td>
                </tr>
            `;
        });

        if (Object.keys(grouped).length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">법인콜 데이터가 없습니다.</td></tr>`;
        }

        corpStatsModal.classList.add('active');
    });

    document.getElementById('closeCorpStatsBtn').addEventListener('click', () => {
        corpStatsModal.classList.remove('active');
    });

});
