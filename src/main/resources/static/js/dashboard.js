/**
 * LoRa Telemetry Dashboard
 * Power BI / Grafana Inspired Analytics
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- Application State ---
    const state = {
        selectedDevice: '',
        timeRange: '24h',
        limit: 50,
        isLive: true,
        eventSource: null,
        reconnectTimer: null,
        charts: {},
        latestRecord: null,
        currentTab: 'dashboard'
    };

    // --- DOM Elements ---
    const deviceSelect = document.getElementById('deviceSelect');
    const timeRangeSelect = document.getElementById('timeRangeSelect');
    const tableLimitSelect = document.getElementById('tableLimitSelect');
    const liveToggleBtn = document.getElementById('liveToggleBtn');
    const btnRefresh = document.getElementById('btnRefresh');
    const btnExportCsv = document.getElementById('btnExportCsv');
    const telemetryTableBody = document.getElementById('telemetryTableBody');
    const tableRecordCount = document.getElementById('tableRecordCount');
    const totalPacketsCount = document.getElementById('totalPacketsCount');
    const lastSeenVal = document.getElementById('lastSeenVal');
    const gatewayStatusBadge = document.getElementById('gatewayStatusBadge');
    const gatewayStatusDot = document.getElementById('gatewayStatusDot');
    const gatewayStatusText = document.getElementById('gatewayStatusText');
    const sseStatusBadge = document.getElementById('sseStatusBadge');
    const themeToggleBtn = document.getElementById('themeToggleBtn');
    const themeToggleIcon = document.getElementById('themeToggleIcon');
    const themeToggleText = document.getElementById('themeToggleText');

    // Navigation & Views
    const navTabDashboard = document.getElementById('navTabDashboard');
    const navTabMethodology = document.getElementById('navTabMethodology');
    const btnBackToDashboard = document.getElementById('btnBackToDashboard');
    const viewDashboard = document.getElementById('viewDashboard');
    const viewMethodology = document.getElementById('viewMethodology');

    // Export Modal Elements
    const exportModal = document.getElementById('exportModal');
    const exportModalCloseBtn = document.getElementById('exportModalCloseBtn');
    const exportModalCancelBtn = document.getElementById('exportModalCancelBtn');
    const exportModalSubmitBtn = document.getElementById('exportModalSubmitBtn');
    const exportModalDevice = document.getElementById('exportModalDevice');
    const exportModeQuickBtn = document.getElementById('exportModeQuickBtn');
    const exportModeCustomBtn = document.getElementById('exportModeCustomBtn');
    const exportQuickContainer = document.getElementById('exportQuickContainer');
    const exportCustomContainer = document.getElementById('exportCustomContainer');
    const exportQuickSelect = document.getElementById('exportQuickSelect');
    const exportDateFrom = document.getElementById('exportDateFrom');
    const exportDateTo = document.getElementById('exportDateTo');
    const exportModalLimit = document.getElementById('exportModalLimit');
    const btnShortcutToday = document.getElementById('btnShortcutToday');
    const btnShortcutYesterday = document.getElementById('btnShortcutYesterday');
    const btnShortcutWeek = document.getElementById('btnShortcutWeek');

    // --- Theme Management (Light / Dark Mode) ---
    function getInitialTheme() {
        const saved = localStorage.getItem('theme');
        if (saved === 'dark' || saved === 'light') {
            return saved;
        }
        return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }

    let currentTheme = getInitialTheme();

    function applyTheme(theme, updateCharts = true) {
        currentTheme = theme;
        const isDark = (theme === 'dark');
        const root = document.documentElement;

        if (isDark) {
            root.classList.add('dark');
        } else {
            root.classList.remove('dark');
        }

        if (themeToggleIcon) {
            themeToggleIcon.className = isDark ? 'fa-solid fa-moon text-amber-400' : 'fa-solid fa-sun text-amber-500';
        }
        if (themeToggleText) {
            themeToggleText.textContent = isDark ? 'Escuro' : 'Claro';
        }

        if (updateCharts) {
            updateChartsTheme(isDark);
        }
    }

    function toggleTheme() {
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        localStorage.setItem('theme', newTheme);
        applyTheme(newTheme, true);
        switchTab(state.currentTab || 'dashboard');
    }

    function updateChartsTheme(isDark) {
        const mode = isDark ? 'dark' : 'light';
        const gridColor = isDark ? '#334155' : '#e2e8f0';
        const labelColor = isDark ? '#94a3b8' : '#64748b';

        Object.entries(state.charts).forEach(([key, chart]) => {
            if (chart) {
                const options = {
                    theme: { mode: mode },
                    grid: { borderColor: gridColor },
                    xaxis: { labels: { style: { colors: labelColor } } },
                    tooltip: { theme: mode }
                };
                // For single-axis charts, update label colors without resetting dual-axis setups
                if (key !== 'environment' && key !== 'lora') {
                    options.yaxis = { labels: { style: { colors: labelColor } } };
                }
                chart.updateOptions(options, false, false);
            }
        });
    }

    if (window.matchMedia) {
        window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
            if (!localStorage.getItem('theme')) {
                applyTheme(e.matches ? 'dark' : 'light', true);
            }
        });
    }

    // --- Chart Palette Options ---
    const commonChartOptions = {
        theme: { mode: currentTheme },
        chart: {
            width: '100%',
            height: '100%',
            background: 'transparent',
            redrawOnWindowResize: true,
            redrawOnParentResize: true,
            toolbar: {
                show: true,
                tools: {
                    download: true,
                    selection: true,
                    zoom: true,
                    zoomin: true,
                    zoomout: true,
                    pan: true,
                    reset: true
                }
            },
            animations: {
                enabled: true,
                easing: 'easeinout',
                speed: 400,
                dynamicAnimation: {
                    enabled: true,
                    speed: 350
                }
            }
        },
        grid: {
            borderColor: currentTheme === 'dark' ? '#334155' : '#e2e8f0',
            strokeDashArray: 3,
            xaxis: { lines: { show: false } },
            yaxis: { lines: { show: true } },
            padding: {
                top: 4,
                right: 12,
                bottom: 28,
                left: 12
            }
        },
        stroke: {
            curve: 'smooth',
            width: 2
        },
        dataLabels: { enabled: false },
        xaxis: {
            type: 'datetime',
            labels: {
                style: { colors: '#94a3b8', fontSize: '11px' },
                datetimeUTC: false,
                hideOverlappingLabels: true,
                rotate: -35,
                rotateAlways: true,
                maxHeight: 55,
                offsetY: 4,
                datetimeFormatter: {
                    year: 'yyyy',
                    month: 'MMM',
                    day: 'dd/MM',
                    hour: 'HH:mm'
                }
            },
            axisBorder: { color: '#334155' },
            axisTicks: { color: '#334155' }
        },
        yaxis: {
            labels: {
                style: { colors: '#94a3b8', fontSize: '11px' }
            }
        },
        tooltip: {
            theme: currentTheme === 'dark' ? 'dark' : 'light',
            x: { format: 'dd/MM/yyyy HH:mm:ss' }
        },
        legend: {
            position: 'top',
            horizontalAlign: 'center',
            offsetY: -4,
            labels: { colors: '#cbd5e1' }
        }
    };

    // --- Initialize ApexCharts ---
    function initCharts() {
        // 1. Environment Chart (Dual Axis)
        const envOptions = {
            ...commonChartOptions,
            series: [
                { name: 'Temperatura (°C)', data: [] },
                { name: 'Umidade (%)', data: [] }
            ],
            colors: ['#f43f5e', '#38bdf8'],
            yaxis: [
                {
                    title: { text: 'Temperatura (°C)', style: { color: '#f43f5e', fontSize: '11px' } },
                    labels: {
                        style: { colors: '#f43f5e' },
                        formatter: val => (val != null ? val.toFixed(1) : '')
                    }
                },
                {
                    opposite: true,
                    title: { text: 'Umidade (%)', style: { color: '#38bdf8', fontSize: '11px' } },
                    labels: {
                        style: { colors: '#38bdf8' },
                        formatter: val => (val != null ? val.toFixed(1) : '')
                    },
                    min: 0,
                    max: 100
                }
            ],
            responsive: [
                {
                    breakpoint: 640,
                    options: {
                        grid: { padding: { left: 4, right: 4, bottom: 32, top: 4 } },
                        yaxis: [
                            {
                                show: true,
                                title: { text: '' },
                                labels: {
                                    style: { colors: '#f43f5e', fontSize: '10px' },
                                    formatter: val => (val != null ? Math.round(val) + '°' : '')
                                }
                            },
                            {
                                opposite: true,
                                show: true,
                                title: { text: '' },
                                labels: {
                                    style: { colors: '#38bdf8', fontSize: '10px' },
                                    formatter: val => (val != null ? Math.round(val) + '%' : '')
                                },
                                min: 0,
                                max: 100
                            }
                        ],
                        xaxis: {
                            labels: {
                                rotate: -35,
                                rotateAlways: true,
                                hideOverlappingLabels: true,
                                maxHeight: 60,
                                offsetY: 4,
                                style: { fontSize: '10px' }
                            }
                        }
                    }
                }
            ]
        };
        state.charts.environment = new ApexCharts(document.getElementById('chartEnvironment'), envOptions);
        state.charts.environment.render();

        // 2. Pressure Chart (Area)
        const presOptions = {
            ...commonChartOptions,
            chart: {
                ...commonChartOptions.chart,
                type: 'area'
            },
            series: [{ name: 'Pressão (hPa)', data: [] }],
            colors: ['#818cf8'],
            fill: {
                type: 'gradient',
                gradient: {
                    shadeIntensity: 1,
                    opacityFrom: 0.45,
                    opacityTo: 0.05,
                    stops: [0, 95, 100]
                }
            },
            yaxis: {
                title: { text: 'hPa', style: { color: '#818cf8', fontSize: '11px' } },
                labels: {
                    style: { colors: '#818cf8' },
                    formatter: val => (val != null ? val.toFixed(1) : '')
                }
            },
            responsive: [
                {
                    breakpoint: 640,
                    options: {
                        grid: { padding: { left: 4, right: 4, bottom: 32, top: 4 } },
                        yaxis: {
                            title: { text: '' },
                            labels: {
                                style: { colors: '#818cf8', fontSize: '10px' },
                                formatter: val => (val != null ? Math.round(val) : '')
                            }
                        },
                        xaxis: {
                            labels: {
                                rotate: -35,
                                rotateAlways: true,
                                hideOverlappingLabels: true,
                                maxHeight: 60,
                                offsetY: 4,
                                style: { fontSize: '10px' }
                            }
                        }
                    }
                }
            ]
        };
        state.charts.pressure = new ApexCharts(document.getElementById('chartPressure'), presOptions);
        state.charts.pressure.render();

        // 3. Motion MPU-9250 Chart (Ax, Ay, Az)
        const motionOptions = {
            ...commonChartOptions,
            series: [
                { name: 'Accel X (g)', data: [] },
                { name: 'Accel Y (g)', data: [] },
                { name: 'Accel Z (g)', data: [] }
            ],
            colors: ['#4ade80', '#fbbf24', '#f87171'],
            yaxis: {
                title: { text: 'Aceleração (g)', style: { color: '#cbd5e1', fontSize: '11px' } },
                labels: {
                    style: { colors: '#cbd5e1' },
                    formatter: val => (val != null ? val.toFixed(3) : '')
                }
            },
            responsive: [
                {
                    breakpoint: 640,
                    options: {
                        grid: { padding: { left: 4, right: 4, bottom: 32, top: 4 } },
                        yaxis: {
                            title: { text: '' },
                            labels: {
                                style: { colors: '#cbd5e1', fontSize: '10px' },
                                formatter: val => (val != null ? val.toFixed(2) : '')
                            }
                        },
                        xaxis: {
                            labels: {
                                rotate: -35,
                                rotateAlways: true,
                                hideOverlappingLabels: true,
                                maxHeight: 60,
                                offsetY: 4,
                                style: { fontSize: '10px' }
                            }
                        }
                    }
                }
            ]
        };
        state.charts.motion = new ApexCharts(document.getElementById('chartMotion'), motionOptions);
        state.charts.motion.render();

        // 4. LoRa Signal Quality Chart (RSSI & SNR)
        const loraOptions = {
            ...commonChartOptions,
            series: [
                { name: 'RSSI (dBm)', data: [] },
                { name: 'SNR (dB)', data: [] }
            ],
            colors: ['#fbbf24', '#a855f7'],
            yaxis: [
                {
                    title: { text: 'RSSI (dBm)', style: { color: '#fbbf24', fontSize: '11px' } },
                    labels: {
                        style: { colors: '#fbbf24' },
                        formatter: val => (val != null ? val.toFixed(1) : '')
                    }
                },
                {
                    opposite: true,
                    title: { text: 'SNR (dB)', style: { color: '#a855f7', fontSize: '11px' } },
                    labels: {
                        style: { colors: '#a855f7' },
                        formatter: val => (val != null ? val.toFixed(1) : '')
                    }
                }
            ],
            responsive: [
                {
                    breakpoint: 640,
                    options: {
                        grid: { padding: { left: 4, right: 4, bottom: 32, top: 4 } },
                        yaxis: [
                            {
                                show: true,
                                title: { text: '' },
                                labels: {
                                    style: { colors: '#fbbf24', fontSize: '10px' },
                                    formatter: val => (val != null ? Math.round(val) : '')
                                }
                            },
                            {
                                opposite: true,
                                show: true,
                                title: { text: '' },
                                labels: {
                                    style: { colors: '#a855f7', fontSize: '10px' },
                                    formatter: val => (val != null ? Math.round(val) : '')
                                }
                            }
                        ],
                        xaxis: {
                            labels: {
                                rotate: -35,
                                rotateAlways: true,
                                hideOverlappingLabels: true,
                                maxHeight: 60,
                                offsetY: 4,
                                style: { fontSize: '10px' }
                            }
                        }
                    }
                }
            ]
        };
        state.charts.lora = new ApexCharts(document.getElementById('chartLora'), loraOptions);
        state.charts.lora.render();

        // 5. Audio Peaks (Bar Chart) - Configured with padding, fixed width, and zero-baseline so bars never overflow
        const audioOptions = {
            ...commonChartOptions,
            chart: {
                ...commonChartOptions.chart,
                type: 'bar',
                height: '100%'
            },
            series: [{ name: 'Pico de Amplitude', data: [] }],
            colors: ['#c084fc'],
            plotOptions: {
                bar: {
                    horizontal: false,
                    columnWidth: '35%',
                    borderRadius: 2,
                    dataLabels: {
                        position: 'top'
                    }
                }
            },
            grid: {
                ...commonChartOptions.grid,
                padding: {
                    left: 12,
                    right: 12,
                    top: 10,
                    bottom: 28
                }
            },
            yaxis: {
                min: 0,
                forceNiceScale: true,
                title: { text: 'Amplitude Relativa', style: { color: '#c084fc', fontSize: '11px' } },
                labels: {
                    style: { colors: '#c084fc' },
                    formatter: val => (val != null ? Math.round(val) : '')
                }
            },
            responsive: [
                {
                    breakpoint: 640,
                    options: {
                        plotOptions: {
                            bar: {
                                columnWidth: '50%'
                            }
                        },
                        grid: {
                            padding: { left: 4, right: 4, top: 10, bottom: 32 }
                        },
                        yaxis: {
                            title: { text: '' },
                            labels: {
                                style: { colors: '#c084fc', fontSize: '10px' },
                                formatter: val => (val != null ? (val >= 1000 ? (val/1000).toFixed(1) + 'k' : Math.round(val)) : '')
                            }
                        },
                        xaxis: {
                            labels: {
                                rotate: -35,
                                rotateAlways: true,
                                hideOverlappingLabels: true,
                                maxHeight: 60,
                                offsetY: 4,
                                style: { fontSize: '10px' }
                            }
                        }
                    }
                }
            ]
        };
        state.charts.audio = new ApexCharts(document.getElementById('chartAudio'), audioOptions);
        state.charts.audio.render();
    }

    // --- Time Filter Calculation ---
    function getTimeFilterIso() {
        const now = new Date();
        switch (state.timeRange) {
            case '1h':
                return new Date(now.getTime() - 60 * 60 * 1000).toISOString();
            case '6h':
                return new Date(now.getTime() - 6 * 60 * 60 * 1000).toISOString();
            case '24h':
                return new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
            case '7d':
                return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
            case 'all':
            default:
                return null;
        }
    }

    // --- Load Devices List ---
    async function loadDevices() {
        try {
            const res = await fetch('/api/v1/telemetry/devices');
            if (!res.ok) throw new Error('Falha ao obter lista de dispositivos');
            const devices = await res.json();

            const currentVal = deviceSelect.value;
            deviceSelect.innerHTML = '<option value="">Todos os Dispositivos</option>';

            devices.forEach(dev => {
                const opt = document.createElement('option');
                opt.value = dev.deviceId;
                opt.textContent = `${dev.deviceId} (${dev.totalPackets} pcts)`;
                if (dev.deviceId === currentVal) {
                    opt.selected = true;
                }
                deviceSelect.appendChild(opt);
            });
        } catch (err) {
            console.error('Erro ao carregar dispositivos:', err);
        }
    }

    // --- Load Stats (KPIs) ---
    async function loadStats() {
        try {
            let url = '/api/v1/telemetry/stats';
            if (state.selectedDevice) {
                url += `?deviceId=${encodeURIComponent(state.selectedDevice)}`;
            }

            const res = await fetch(url);
            if (!res.ok) throw new Error('Falha ao obter estatísticas');
            const stats = await res.json();

            updateKpis(stats);
            updateAutomatedInsights(state.latestRecord, stats);
        } catch (err) {
            console.error('Erro ao carregar estatísticas:', err);
        }
    }

    // --- Update KPI Display ---
    function updateKpis(stats) {
        // Total packets and last seen
        totalPacketsCount.textContent = stats.totalPackets ? stats.totalPackets.toLocaleString() : '0';

        if (stats.lastSeenAt) {
            const date = new Date(stats.lastSeenAt);
            lastSeenVal.textContent = date.toLocaleTimeString() + ' (' + date.toLocaleDateString() + ')';
            updateGatewayStatus(date);
        } else {
            lastSeenVal.textContent = 'Sem registros';
            updateGatewayStatus(null);
        }

        // Temp
        if (stats.temperature) {
            document.getElementById('kpiTempCurrent').textContent = formatVal(stats.temperature.current, 1);
            document.getElementById('kpiTempMin').textContent = formatVal(stats.temperature.min, 1) + '°';
            document.getElementById('kpiTempMax').textContent = formatVal(stats.temperature.max, 1) + '°';
            document.getElementById('kpiTempAvg').textContent = formatVal(stats.temperature.avg, 1) + '°';
        }

        // Humidity
        if (stats.humidity) {
            const humCur = stats.humidity.current;
            document.getElementById('kpiHumCurrent').textContent = formatVal(humCur, 1);
            document.getElementById('kpiHumMin').textContent = formatVal(stats.humidity.min, 1) + '%';
            document.getElementById('kpiHumMax').textContent = formatVal(stats.humidity.max, 1) + '%';
            if (humCur != null) {
                document.getElementById('humProgressBar').style.width = Math.min(100, Math.max(0, humCur)) + '%';
            }
        }

        // Pressure
        if (stats.pressure) {
            const presCur = stats.pressure.current;
            document.getElementById('kpiPresCurrent').textContent = formatVal(presCur, 1);
            document.getElementById('kpiPresAvg').textContent = formatVal(stats.pressure.avg, 1);

            let status = 'Estável';
            if (presCur != null) {
                // Adaptive thresholds for high-altitude regions (~900-1000m: 905-918 hPa) vs. sea level (1005-1020 hPa)
                const isAltitude = presCur < 960;
                const highThreshold = isAltitude ? 918 : 1020;
                const lowThreshold = isAltitude ? 905 : 1005;

                if (presCur > highThreshold) status = 'Alta Pressão';
                else if (presCur < lowThreshold) status = 'Baixa Pressão';
            }
            document.getElementById('kpiPresStatus').textContent = status;
        }

        // LoRa Link Health
        if (stats.rssi && stats.snr) {
            document.getElementById('kpiRssiCurrent').textContent = formatVal(stats.rssi.current, 1);
            document.getElementById('kpiSnrCurrent').textContent = formatVal(stats.snr.current, 1);
            document.getElementById('kpiRssiAvg').textContent = formatVal(stats.rssi.avg, 1) + ' dBm';
            document.getElementById('kpiSnrAvg').textContent = formatVal(stats.snr.avg, 1) + ' dB';

            const badge = document.getElementById('kpiLoraBadge');
            badge.textContent = stats.linkHealth || 'Desconhecido';
            if (stats.linkHealth === 'Excelente') {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
            } else if (stats.linkHealth === 'Bom') {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20';
            } else {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20';
            }
        }

        // Power
        if (stats.batteryVoltage) {
            document.getElementById('kpiBatteryVoltage').textContent = formatVal(stats.batteryVoltage.current, 2);
        }
        if (stats.current_mA) {
            document.getElementById('kpiCurrentmA').textContent = formatVal(stats.current_mA.current, 1);
        }

        // Audio
        if (stats.peakAmplitude) {
            document.getElementById('kpiAudioCurrent').textContent = formatVal(stats.peakAmplitude.current, 0);
            document.getElementById('kpiAudioMax').textContent = formatVal(stats.peakAmplitude.max, 0);
            document.getElementById('kpiAudioAvg').textContent = formatVal(stats.peakAmplitude.avg, 0);
        }
    }

    function formatVal(val, decimals = 1) {
        if (val === null || val === undefined) return '--';
        return val.toFixed(decimals);
    }

    // --- Automated Real-time Analysis & Diagnostics ---
    function updateAutomatedInsights(r, stats) {
        // 1. Bioclimatic & Dew Point Calculation (Magnus-Tetens)
        const temp = r?.environment?.temperature ?? stats?.temperature?.current ?? stats?.temperature?.avg;
        const hum = r?.environment?.humidity ?? stats?.humidity?.current ?? stats?.humidity?.avg;

        if (temp != null && hum != null && hum > 0) {
            // Magnus-Tetens coefficients: a = 17.27, b = 237.7
            const alpha = ((17.27 * temp) / (237.7 + temp)) + Math.log(hum / 100.0);
            const dewPoint = (237.7 * alpha) / (17.27 - alpha);
            const condensationMargin = temp - dewPoint;

            // Simplified Heat Index (Steadman approximation)
            let heatIndex = temp;
            if (temp >= 26 && hum >= 40) {
                heatIndex = -8.784 + 1.611 * temp + 2.338 * hum - 0.146 * temp * hum;
            }

            document.getElementById('diagDewPoint').textContent = dewPoint.toFixed(1) + ' °C';
            document.getElementById('diagCondensationMargin').textContent = condensationMargin.toFixed(1) + ' °C';
            document.getElementById('diagHeatIndex').textContent = heatIndex.toFixed(1) + ' °C';

            const badge = document.getElementById('diagDewBadge');
            const desc = document.getElementById('diagDewDesc');

            if (condensationMargin < 2.5) {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20';
                badge.textContent = 'Risco Orvalho';
                desc.innerHTML = `<strong class="text-rose-400">Alerta de Condensação:</strong> Margem de orvalho muito baixa (${condensationMargin.toFixed(1)}°C). Risco de umidade nas trilhas eletrônicas do nó sensor.`;
            } else if (hum > 75) {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20';
                badge.textContent = 'Alta Umidade';
                desc.innerHTML = `Ambiente úmido (${hum.toFixed(1)}%). Ponto de orvalho em ${dewPoint.toFixed(1)}°C com margem de segurança de ${condensationMargin.toFixed(1)}°C contra condensação.`;
            } else if (hum < 30) {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20';
                badge.textContent = 'Ambiente Seco';
                desc.innerHTML = `Baixa umidade relativa (${hum.toFixed(1)}%). Ponto de orvalho baixo (${dewPoint.toFixed(1)}°C), sem risco de condensação.`;
            } else {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
                badge.textContent = 'Confortável';
                desc.innerHTML = `Condições bioclimáticas ideais. Margem térmica de ${condensationMargin.toFixed(1)}°C acima do ponto de orvalho.`;
            }
        }

        // 2. LoRa RF Diagnostics (Fade Margin & Link Health)
        const rssi = r?.lora?.rssi ?? stats?.rssi?.current ?? stats?.rssi?.avg;
        const snr = r?.lora?.snr ?? stats?.snr?.current ?? stats?.snr?.avg;
        const freqErr = r?.lora?.freqError ?? 0.0;

        if (rssi != null && snr != null) {
            // Sensitivity threshold typical for LoRa SF7/BW125 is approx -123 dBm
            const sensitivityThreshold = -123.0;
            const fadeMargin = rssi - sensitivityThreshold;

            let lossEst = 0.0;
            if (snr < -5) lossEst = 25.0;
            else if (snr < 0) lossEst = 5.0;
            else if (snr < 5) lossEst = 0.5;
            else lossEst = 0.01;

            document.getElementById('diagFadeMargin').textContent = (fadeMargin > 0 ? '+' : '') + fadeMargin.toFixed(1) + ' dB';
            document.getElementById('diagFreqError').textContent = freqErr.toFixed(1) + ' Hz';
            document.getElementById('diagPacketLossEst').textContent = '< ' + lossEst.toFixed(1) + '%';

            const badge = document.getElementById('diagLoraBadge');
            const desc = document.getElementById('diagLoraDesc');

            if (fadeMargin > 30 && snr >= 6) {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
                badge.textContent = 'Link Robusto';
                desc.innerHTML = `<strong class="text-emerald-400">Enlace Ótimo:</strong> Margem de desvanecimento de ${fadeMargin.toFixed(0)} dB. Desvio de oscilador estável em ${Math.abs(freqErr).toFixed(0)} Hz.`;
            } else if (fadeMargin >= 15 && snr >= 0) {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20';
                badge.textContent = 'Operacional';
                desc.innerHTML = `Comunicação RF estável. Margem de ${fadeMargin.toFixed(0)} dB acima do limiar térmico com SNR de ${snr.toFixed(1)} dB.`;
            } else {
                badge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20';
                badge.textContent = 'Sinal Crítico';
                desc.innerHTML = `<strong class="text-amber-400">Atenção RF:</strong> SNR próximo ao limiar de ruído (${snr.toFixed(1)} dB). Recomenda-se elevar a antena ou elevar o Spreading Factor.`;
            }
        }

        // 3. Kinematics MPU-9250 (Vector Magnitude & Structural Vibration)
        const ax = r?.motion?.accelX ?? 0.0;
        const ay = r?.motion?.accelY ?? 0.0;
        const az = r?.motion?.accelZ ?? 1.0;

        const magnitude = Math.sqrt(ax * ax + ay * ay + az * az);
        const deviation = Math.abs(magnitude - 1.0); // Deviation from 1G standard gravity
        const tiltDeg = Math.acos(Math.min(1.0, Math.max(-1.0, Math.abs(az) / (magnitude || 1)))) * (180.0 / Math.PI);

        document.getElementById('diagAccelMagnitude').textContent = magnitude.toFixed(3) + ' g';
        document.getElementById('diagGravityDeviation').textContent = (deviation > 0 ? '±' : '') + deviation.toFixed(3) + ' g';
        document.getElementById('diagTiltAngle').textContent = tiltDeg.toFixed(1) + '°';

        const mBadge = document.getElementById('diagMotionBadge');
        const mDesc = document.getElementById('diagMotionDesc');

        if (deviation <= 0.15) {
            mBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
            mBadge.textContent = 'Estável / Repouso';
            mDesc.innerHTML = `Dispositivo em repouso mecânico nominal (|A| = ${magnitude.toFixed(3)}g). Sem vibração significativa detectada.`;
        } else if (deviation <= 0.40) {
            mBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 border border-amber-500/20';
            mBadge.textContent = 'Vibração Contínua';
            mDesc.innerHTML = `Vibração mecânica ativa detectada (desvio de ±${(deviation * 1000).toFixed(0)} mg). Possível rotação de motores ou rajadas de vento.`;
        } else {
            mBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20';
            mBadge.textContent = 'Impacto / Choque';
            mDesc.innerHTML = `<strong class="text-rose-400">Alerta Dinâmico:</strong> Aceleração brusca de ${magnitude.toFixed(2)}g detectada (desvio de ±${(deviation * 1000).toFixed(0)} mg). Indicativo de impacto mecânico ou inclinação repentina (${tiltDeg.toFixed(1)}°).`;
        }

        // 4. Power Management & Acoustics
        const volt = r?.power?.batteryVoltage ?? stats?.batteryVoltage?.current ?? 3.3;
        const curr = r?.power?.current_mA ?? stats?.current_mA?.current ?? 45.0;
        const powerMw = volt * curr;

        // Estimated Battery State of Charge (SoC) for 3.0V - 4.2V range
        let soc = Math.round(((volt - 3.0) / (4.2 - 3.0)) * 100.0);
        soc = Math.max(0, Math.min(100, soc));

        const audioPeak = r?.audio?.peakAmplitude ?? stats?.peakAmplitude?.current ?? 0;
        let audioLabel = 'Silencioso';
        if (audioPeak > 2500) audioLabel = 'Ruído Elevado';
        else if (audioPeak > 1200) audioLabel = 'Moderado';

        document.getElementById('diagInstantPower').textContent = powerMw.toFixed(1) + ' mW';
        document.getElementById('diagBatterySoC').textContent = soc + ' %';
        document.getElementById('diagAudioProfile').textContent = audioLabel;

        const pBadge = document.getElementById('diagPowerBadge');
        const pDesc = document.getElementById('diagPowerDesc');

        if (volt >= 3.6) {
            pBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
            pBadge.textContent = 'Carga Ótima';
            pDesc.innerHTML = `Bateria operando com alta carga (${soc}%). Consumo instantâneo de ${powerMw.toFixed(1)} mW (${curr.toFixed(1)} mA).`;
        } else if (volt >= 3.25) {
            pBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20';
            pBadge.textContent = 'Nominal';
            pDesc.innerHTML = `Alimentação estável (${volt.toFixed(2)}V). Dissipação de potência estimada em ${powerMw.toFixed(1)} mW em regime ativo.`;
        } else {
            pBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20';
            pBadge.textContent = 'Bateria Baixa';
            pDesc.innerHTML = `<strong class="text-rose-400">Alerta de Energia:</strong> Tensão em ${volt.toFixed(2)}V (SoC ~${soc}%). Recomenda-se recarga ou substituição da célula.`;
        }
    }

    // --- Gateway Status Calculation (Online if active within 10 min) ---
    function updateGatewayStatus(lastSeenDate) {
        const isOnline = lastSeenDate && (new Date().getTime() - lastSeenDate.getTime() < 10 * 60 * 1000);

        if (isOnline) {
            gatewayStatusDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 status-dot-online';
            gatewayStatusText.textContent = 'Gateway Online';
            gatewayStatusBadge.className = 'h-10 hidden md:flex items-center gap-2 px-3.5 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30 shadow-xs shrink-0 transition-colors';

            const mobile = document.getElementById('gatewayStatusMobile');
            if (mobile) {
                mobile.className = 'md:hidden h-10 flex items-center gap-2 px-3 rounded-xl text-xs font-semibold bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30 shadow-xs shrink-0 transition-colors';
                mobile.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500 status-dot-online"></span><span class="whitespace-nowrap leading-none">Online</span>';
            }
        } else {
            gatewayStatusDot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400 dark:bg-slate-500';
            gatewayStatusText.textContent = 'Gateway Offline';
            gatewayStatusBadge.className = 'h-10 hidden md:flex items-center gap-2 px-3.5 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800/80 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 shadow-xs shrink-0 transition-colors';

            const mobile = document.getElementById('gatewayStatusMobile');
            if (mobile) {
                mobile.className = 'md:hidden h-10 flex items-center gap-2 px-3 rounded-xl text-xs font-medium bg-slate-100 text-slate-700 dark:bg-slate-800/80 dark:text-slate-300 border border-slate-200 dark:border-slate-700/60 shadow-xs shrink-0 transition-colors';
                mobile.innerHTML = '<span class="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500"></span><span class="whitespace-nowrap leading-none">Offline</span>';
            }
        }
    }

    // --- Load History & Populate Charts & Table ---
    async function loadHistory() {
        try {
            let url = `/api/v1/telemetry/history?limit=${state.limit}`;
            if (state.selectedDevice) {
                url += `&deviceId=${encodeURIComponent(state.selectedDevice)}`;
            }

            const fromIso = getTimeFilterIso();
            if (fromIso) {
                url += `&from=${encodeURIComponent(fromIso)}`;
            }

            const res = await fetch(url);
            if (!res.ok) throw new Error('Falha ao obter histórico de telemetria');
            const data = await res.json();
            if (data && data.length > 0) {
                state.latestRecord = data[0];
            }

            updateCharts(data);
            updateTable(data);
            updateAutomatedInsights(state.latestRecord, null);
        } catch (err) {
            console.error('Erro ao carregar histórico:', err);
        }
    }

    // --- Update Charts Data ---
    function updateCharts(records) {
        // Records arrive newest-first, we need chronological (oldest-first) for ApexCharts
        const chronological = [...records].reverse();

        const tempSeries = [];
        const humSeries = [];
        const presSeries = [];
        const axSeries = [];
        const aySeries = [];
        const azSeries = [];
        const rssiSeries = [];
        const snrSeries = [];
        const audioSeries = [];

        chronological.forEach(r => {
            const time = new Date(r.receivedAt).getTime();

            if (r.environment) {
                if (r.environment.temperature != null) tempSeries.push([time, r.environment.temperature]);
                if (r.environment.humidity != null) humSeries.push([time, r.environment.humidity]);
                if (r.environment.pressure != null) presSeries.push([time, r.environment.pressure]);
            }

            if (r.motion) {
                if (r.motion.accelX != null) axSeries.push([time, r.motion.accelX]);
                if (r.motion.accelY != null) aySeries.push([time, r.motion.accelY]);
                if (r.motion.accelZ != null) azSeries.push([time, r.motion.accelZ]);
            }

            if (r.lora) {
                if (r.lora.rssi != null) rssiSeries.push([time, r.lora.rssi]);
                if (r.lora.snr != null) snrSeries.push([time, r.lora.snr]);
            }

            if (r.audio && r.audio.peakAmplitude != null) {
                audioSeries.push([time, r.audio.peakAmplitude]);
            }
        });

        state.charts.environment.updateSeries([
            { name: 'Temperatura (°C)', data: tempSeries },
            { name: 'Umidade (%)', data: humSeries }
        ]);

        state.charts.pressure.updateSeries([
            { name: 'Pressão (hPa)', data: presSeries }
        ]);

        state.charts.motion.updateSeries([
            { name: 'Accel X (g)', data: axSeries },
            { name: 'Accel Y (g)', data: aySeries },
            { name: 'Accel Z (g)', data: azSeries }
        ]);

        state.charts.lora.updateSeries([
            { name: 'RSSI (dBm)', data: rssiSeries },
            { name: 'SNR (dB)', data: snrSeries }
        ]);

        // Ensure bar chart has appropriate datetime margins so boundary bars do not bleed into Y-axis or container edges
        if (audioSeries.length > 0) {
            const timestamps = audioSeries.map(pt => pt[0]);
            const minTime = Math.min(...timestamps);
            const maxTime = Math.max(...timestamps);
            const timeSpan = maxTime - minTime;
            // Pad by 3% of total time span, at least 60 seconds, to keep bars comfortably within plot boundaries
            const paddingMs = timeSpan > 0 ? Math.max(timeSpan * 0.03, 60000) : 60000;
            state.charts.audio.updateOptions({
                xaxis: {
                    min: minTime - paddingMs,
                    max: maxTime + paddingMs
                }
            }, false, false);
        } else {
            state.charts.audio.updateOptions({
                xaxis: {
                    min: undefined,
                    max: undefined
                }
            }, false, false);
        }

        state.charts.audio.updateSeries([
            { name: 'Pico de Amplitude', data: audioSeries }
        ]);
    }

    // --- Update Telemetry Table ---
    function updateTable(records) {
        tableRecordCount.textContent = records.length;

        if (records.length === 0) {
            telemetryTableBody.innerHTML = `
                <tr>
                    <td colspan="12" class="py-8 text-center text-slate-500">
                        Nenhum registro encontrado para o filtro selecionado.
                    </td>
                </tr>
            `;
            return;
        }

        telemetryTableBody.innerHTML = records.map(renderTableRow).join('');
    }

    function renderTableRow(r) {
        const date = new Date(r.receivedAt);
        const timeStr = date.toLocaleTimeString() + ' ' + date.toLocaleDateString();

        const temp = r.environment?.temperature != null ? r.environment.temperature.toFixed(1) : '--';
        const hum = r.environment?.humidity != null ? r.environment.humidity.toFixed(1) : '--';
        const pres = r.environment?.pressure != null ? r.environment.pressure.toFixed(1) : '--';

        const ax = r.motion?.accelX != null ? r.motion.accelX.toFixed(2) : '-';
        const ay = r.motion?.accelY != null ? r.motion.accelY.toFixed(2) : '-';
        const az = r.motion?.accelZ != null ? r.motion.accelZ.toFixed(2) : '-';
        const motionStr = `${ax}, ${ay}, ${az}`;

        const audio = r.audio?.peakAmplitude != null ? r.audio.peakAmplitude : '--';
        const bat = r.power?.batteryVoltage != null ? r.power.batteryVoltage.toFixed(2) + ' V' : '--';
        const curr = r.power?.current_mA != null ? r.power.current_mA.toFixed(1) + ' mA' : '--';

        const rssi = r.lora?.rssi != null ? r.lora.rssi.toFixed(1) : '--';
        const snr = r.lora?.snr != null ? r.lora.snr.toFixed(1) : '--';
        const loraStr = `${rssi} / ${snr} dB`;

        return `
            <tr class="hover:bg-slate-800/40 transition-colors">
                <td class="py-2.5 px-3 text-slate-300">${timeStr}</td>
                <td class="py-2.5 px-3 font-semibold text-sky-400">${escapeHtml(r.deviceId)}</td>
                <td class="py-2.5 px-3 text-slate-400">${escapeHtml(r.gatewayMac)}</td>
                <td class="py-2.5 px-3 text-center text-slate-400">#${r.packetId ?? '--'}</td>
                <td class="py-2.5 px-3 text-right font-medium ${getTempColor(r.environment?.temperature)}">${temp}</td>
                <td class="py-2.5 px-3 text-right text-sky-300">${hum}</td>
                <td class="py-2.5 px-3 text-right text-indigo-300">${pres}</td>
                <td class="py-2.5 px-3 text-center text-slate-400">${motionStr}</td>
                <td class="py-2.5 px-3 text-right text-purple-300">${audio}</td>
                <td class="py-2.5 px-3 text-right text-amber-300">${bat}</td>
                <td class="py-2.5 px-3 text-right text-slate-300">${curr}</td>
                <td class="py-2.5 px-3 text-center ${getRssiColor(r.lora?.rssi)}">${loraStr}</td>
            </tr>
        `;
    }

    function getTempColor(val) {
        if (val == null) return 'text-slate-400';
        if (val > 32) return 'text-rose-400 font-bold';
        if (val < 18) return 'text-sky-400';
        return 'text-emerald-400';
    }

    function getRssiColor(val) {
        if (val == null) return 'text-slate-400';
        if (val >= -85) return 'text-emerald-400';
        if (val >= -105) return 'text-amber-400';
        return 'text-rose-400';
    }

    function escapeHtml(str) {
        if (!str) return '';
        return str.replace(/[&<>"']/g, m => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        }[m]));
    }

    // --- Server-Sent Events (SSE Stream) ---
    function connectSSE() {
        if (state.eventSource) {
            state.eventSource.close();
        }

        sseStatusBadge.textContent = 'Conectando';
        sseStatusBadge.className = 'px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/10 text-amber-400 border border-amber-500/20';

        const es = new EventSource('/api/v1/telemetry/stream');
        state.eventSource = es;

        es.addEventListener('connected', () => {
            sseStatusBadge.textContent = 'Online';
            sseStatusBadge.className = 'px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20';
        });

        es.addEventListener('telemetry', event => {
            try {
                const record = JSON.parse(event.data);
                handleNewRecord(record);
            } catch (e) {
                console.error('Falha ao processar evento SSE:', e);
            }
        });

        es.addEventListener('ping', () => {
            // Heartbeat alive
        });

        es.onerror = () => {
            sseStatusBadge.textContent = 'Desconectado';
            sseStatusBadge.className = 'px-2 py-0.5 rounded text-[11px] font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20';
            es.close();

            if (state.isLive) {
                clearTimeout(state.reconnectTimer);
                state.reconnectTimer = setTimeout(connectSSE, 5000);
            }
        };
    }

    function handleNewRecord(record) {
        if (!state.isLive) return;

        // If filter is active and doesn't match this record, ignore
        if (state.selectedDevice && record.deviceId !== state.selectedDevice) {
            return;
        }

        // Visual flash on KPI cards
        const cards = ['cardTemp', 'cardHum', 'cardPres', 'cardLora', 'cardPower', 'cardAudio'];
        cards.forEach(c => {
            const el = document.getElementById(c);
            if (el) {
                el.classList.remove('flash-update');
                void el.offsetWidth; // Trigger reflow
                el.classList.add('flash-update');
            }
        });

        // Prepend to table
        const rowHtml = renderTableRow(record);
        if (telemetryTableBody.querySelector('td[colspan]')) {
            telemetryTableBody.innerHTML = rowHtml;
        } else {
            telemetryTableBody.insertAdjacentHTML('afterbegin', rowHtml);
            // Limit rows in DOM
            while (telemetryTableBody.children.length > state.limit) {
                telemetryTableBody.removeChild(telemetryTableBody.lastElementChild);
            }
        }
        tableRecordCount.textContent = telemetryTableBody.children.length;

        // Update state and automated real-time insights
        state.latestRecord = record;
        updateAutomatedInsights(record, null);

        // Update current KPI values immediately from the SSE record without hitting MongoDB
        if (record.receivedAt) {
            const date = new Date(record.receivedAt);
            lastSeenVal.textContent = date.toLocaleTimeString() + ' (' + date.toLocaleDateString() + ')';
            updateGatewayStatus(date);
        }
        if (record.environment) {
            if (record.environment.temperature != null) {
                document.getElementById('kpiTempCurrent').textContent = formatVal(record.environment.temperature, 1);
            }
            if (record.environment.humidity != null) {
                document.getElementById('kpiHumCurrent').textContent = formatVal(record.environment.humidity, 1);
                document.getElementById('humProgressBar').style.width = Math.min(100, Math.max(0, record.environment.humidity)) + '%';
            }
            if (record.environment.pressure != null) {
                document.getElementById('kpiPresCurrent').textContent = formatVal(record.environment.pressure, 1);
            }
        }
        if (record.lora) {
            if (record.lora.rssi != null) document.getElementById('kpiRssiCurrent').textContent = formatVal(record.lora.rssi, 1);
            if (record.lora.snr != null) document.getElementById('kpiSnrCurrent').textContent = formatVal(record.lora.snr, 1);
        }
        if (record.power) {
            if (record.power.batteryVoltage != null) document.getElementById('kpiBatteryVoltage').textContent = formatVal(record.power.batteryVoltage, 2);
            if (record.power.current_mA != null) document.getElementById('kpiCurrentmA').textContent = formatVal(record.power.current_mA, 1);
        }
        if (record.audio && record.audio.peakAmplitude != null) {
            document.getElementById('kpiAudioCurrent').textContent = formatVal(record.audio.peakAmplitude, 0);
        }

        // Throttle heavy aggregation queries to at most once every 30s
        const nowMs = Date.now();
        if (!state.lastStatsRefreshMs || (nowMs - state.lastStatsRefreshMs >= 30000)) {
            state.lastStatsRefreshMs = nowMs;
            loadStats();
            loadDevices();
        }

        // Toast notification
        showToast(`Pacote #${record.packetId} recebido de ${record.deviceId}`);
    }

    function showToast(message) {
        const container = document.getElementById('toastContainer');
        const toast = document.createElement('div');
        toast.className = 'pointer-events-auto flex items-center gap-2 px-3 py-2 bg-slate-900 border border-sky-500/30 rounded-lg text-xs text-sky-200 shadow-xl transition-all duration-300 opacity-0 translate-y-2';
        toast.innerHTML = `<i class="fa-solid fa-satellite-dish text-sky-400"></i> <span>${escapeHtml(message)}</span>`;

        container.appendChild(toast);
        requestAnimationFrame(() => {
            toast.classList.remove('opacity-0', 'translate-y-2');
        });

        setTimeout(() => {
            toast.classList.add('opacity-0', 'translate-y-2');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // --- Tab Navigation Management ---
    function switchTab(tabName) {
        if (!viewDashboard || !viewMethodology) return;
        state.currentTab = tabName;

        const isDark = document.documentElement.classList.contains('dark');

        if (tabName === 'dashboard') {
            viewDashboard.classList.remove('hidden');
            viewMethodology.classList.add('hidden');

            if (navTabDashboard) {
                navTabDashboard.className = isDark
                    ? 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold bg-slate-900 text-sky-300 border border-slate-700 shadow-xs transition-all cursor-pointer whitespace-nowrap'
                    : 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold bg-white text-sky-700 border border-slate-200/90 shadow-xs transition-all cursor-pointer whitespace-nowrap';
            }
            if (navTabMethodology) {
                navTabMethodology.className = isDark
                    ? 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-700/50 border border-transparent transition-all cursor-pointer whitespace-nowrap'
                    : 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent transition-all cursor-pointer whitespace-nowrap';
            }

            // Recalculate chart dimensions after unhiding
            setTimeout(() => {
                window.dispatchEvent(new Event('resize'));
            }, 100);
        } else if (tabName === 'methodology') {
            viewDashboard.classList.add('hidden');
            viewMethodology.classList.remove('hidden');

            if (navTabDashboard) {
                navTabDashboard.className = isDark
                    ? 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-slate-700/50 border border-transparent transition-all cursor-pointer whitespace-nowrap'
                    : 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/60 border border-transparent transition-all cursor-pointer whitespace-nowrap';
            }
            if (navTabMethodology) {
                navTabMethodology.className = isDark
                    ? 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold bg-slate-900 text-sky-300 border border-slate-700 shadow-xs transition-all cursor-pointer whitespace-nowrap'
                    : 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold bg-white text-sky-700 border border-slate-200/90 shadow-xs transition-all cursor-pointer whitespace-nowrap';
            }
        }
    }

    if (navTabDashboard) {
        navTabDashboard.addEventListener('click', () => switchTab('dashboard'));
    }
    if (navTabMethodology) {
        navTabMethodology.addEventListener('click', () => switchTab('methodology'));
    }
    if (btnBackToDashboard) {
        btnBackToDashboard.addEventListener('click', () => {
            switchTab('dashboard');
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });
    }

    // Direct jump links from diagnostic cards to methodology sections
    document.querySelectorAll('.btn-jump-methodology').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            const targetId = btn.getAttribute('data-jump');
            switchTab('methodology');
            if (targetId) {
                setTimeout(() => {
                    const el = document.getElementById(targetId);
                    if (el) {
                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                }, 120);
            }
        });
    });

    // --- CSV Export Modal & Date Range Filtering ---
    let exportMode = 'quick'; // 'quick' | 'custom'

    function formatToDateTimeLocal(date) {
        const pad = num => String(num).padStart(2, '0');
        const y = date.getFullYear();
        const m = pad(date.getMonth() + 1);
        const d = pad(date.getDate());
        const h = pad(date.getHours());
        const min = pad(date.getMinutes());
        return `${y}-${m}-${d}T${h}:${min}`;
    }

    function openExportModal() {
        if (!exportModal) return;

        // Populate available devices dynamically
        if (exportModalDevice && deviceSelect) {
            exportModalDevice.innerHTML = '<option value="">Todos os Dispositivos (Global)</option>';
            Array.from(deviceSelect.options).forEach(opt => {
                if (opt.value) {
                    const optEl = document.createElement('option');
                    optEl.value = opt.value;
                    optEl.textContent = opt.textContent;
                    if (opt.value === state.selectedDevice) {
                        optEl.selected = true;
                    }
                    exportModalDevice.appendChild(optEl);
                }
            });
        }

        // Initialize default custom date window: past 24h to now
        const now = new Date();
        const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        if (exportDateTo) exportDateTo.value = formatToDateTimeLocal(now);
        if (exportDateFrom) exportDateFrom.value = formatToDateTimeLocal(yesterday);

        // Sync quick selector with current active time range if matching
        if (exportQuickSelect && state.timeRange) {
            const matchOpt = exportQuickSelect.querySelector(`option[value="${state.timeRange}"]`);
            if (matchOpt) exportQuickSelect.value = state.timeRange;
        }

        setExportMode('quick');
        exportModal.classList.remove('hidden');
        exportModal.classList.add('flex');
    }

    function closeExportModal() {
        if (!exportModal) return;
        exportModal.classList.add('hidden');
        exportModal.classList.remove('flex');
    }

    function setExportMode(mode) {
        exportMode = mode;
        if (mode === 'quick') {
            if (exportQuickContainer) exportQuickContainer.classList.remove('hidden');
            if (exportCustomContainer) exportCustomContainer.classList.add('hidden');
            if (exportModeQuickBtn) {
                exportModeQuickBtn.className = 'px-3 py-2 rounded-lg font-semibold text-xs border border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer';
            }
            if (exportModeCustomBtn) {
                exportModeCustomBtn.className = 'px-3 py-2 rounded-lg font-medium text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400 flex items-center justify-center gap-1.5 transition-all cursor-pointer';
            }
        } else {
            if (exportQuickContainer) exportQuickContainer.classList.add('hidden');
            if (exportCustomContainer) exportCustomContainer.classList.remove('hidden');
            if (exportModeCustomBtn) {
                exportModeCustomBtn.className = 'px-3 py-2 rounded-lg font-semibold text-xs border border-sky-500 bg-sky-50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 flex items-center justify-center gap-1.5 transition-all cursor-pointer';
            }
            if (exportModeQuickBtn) {
                exportModeQuickBtn.className = 'px-3 py-2 rounded-lg font-medium text-xs border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-400 flex items-center justify-center gap-1.5 transition-all cursor-pointer';
            }
        }
    }

    function submitExport() {
        let url = '/api/v1/telemetry/export/csv';
        const params = new URLSearchParams();

        // Selected Device filter
        const selectedDev = exportModalDevice ? exportModalDevice.value : state.selectedDevice;
        if (selectedDev) {
            params.append('deviceId', selectedDev);
        }

        // Limit parameter
        const limitVal = exportModalLimit ? (parseInt(exportModalLimit.value, 10) || 10000) : 10000;
        params.append('limit', limitVal);

        // Date range filtering
        if (exportMode === 'quick') {
            const range = exportQuickSelect ? exportQuickSelect.value : state.timeRange;
            const now = new Date();
            let fromDate = null;
            if (range === '1h') fromDate = new Date(now.getTime() - 3600000);
            else if (range === '6h') fromDate = new Date(now.getTime() - 6 * 3600000);
            else if (range === '24h') fromDate = new Date(now.getTime() - 24 * 3600000);
            else if (range === '7d') fromDate = new Date(now.getTime() - 7 * 24 * 3600000);
            else if (range === '30d') fromDate = new Date(now.getTime() - 30 * 24 * 3600000);

            if (fromDate) {
                params.append('from', fromDate.toISOString());
            }
        } else {
            const fromVal = exportDateFrom ? exportDateFrom.value : '';
            const toVal = exportDateTo ? exportDateTo.value : '';

            if (fromVal && toVal && new Date(fromVal) > new Date(toVal)) {
                showToast('A data inicial não pode ser posterior à data final.', 'error');
                return;
            }

            if (fromVal) {
                const fDate = new Date(fromVal);
                if (!isNaN(fDate.getTime())) {
                    params.append('from', fDate.toISOString());
                }
            }
            if (toVal) {
                const tDate = new Date(toVal);
                if (!isNaN(tDate.getTime())) {
                    params.append('to', tDate.toISOString());
                }
            }
        }

        const query = params.toString();
        if (query) {
            url += '?' + query;
        }

        closeExportModal();
        showToast('Download do arquivo CSV iniciado...', 'success');
        window.location.href = url;
    }

    // Modal Events
    if (btnExportCsv) {
        btnExportCsv.addEventListener('click', openExportModal);
    }
    if (exportModalCloseBtn) {
        exportModalCloseBtn.addEventListener('click', closeExportModal);
    }
    if (exportModalCancelBtn) {
        exportModalCancelBtn.addEventListener('click', closeExportModal);
    }
    if (exportModalSubmitBtn) {
        exportModalSubmitBtn.addEventListener('click', submitExport);
    }
    if (exportModeQuickBtn) {
        exportModeQuickBtn.addEventListener('click', () => setExportMode('quick'));
    }
    if (exportModeCustomBtn) {
        exportModeCustomBtn.addEventListener('click', () => setExportMode('custom'));
    }

    // Modal background click and Escape key dismissal
    if (exportModal) {
        exportModal.addEventListener('click', (e) => {
            if (e.target === exportModal) closeExportModal();
        });
    }
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && exportModal && !exportModal.classList.contains('hidden')) {
            closeExportModal();
        }
    });

    // Custom date shortcuts
    if (btnShortcutToday) {
        btnShortcutToday.addEventListener('click', () => {
            const start = new Date();
            start.setHours(0, 0, 0, 0);
            const end = new Date();
            if (exportDateFrom) exportDateFrom.value = formatToDateTimeLocal(start);
            if (exportDateTo) exportDateTo.value = formatToDateTimeLocal(end);
        });
    }
    if (btnShortcutYesterday) {
        btnShortcutYesterday.addEventListener('click', () => {
            const start = new Date();
            start.setDate(start.getDate() - 1);
            start.setHours(0, 0, 0, 0);
            const end = new Date();
            end.setDate(end.getDate() - 1);
            end.setHours(23, 59, 59, 999);
            if (exportDateFrom) exportDateFrom.value = formatToDateTimeLocal(start);
            if (exportDateTo) exportDateTo.value = formatToDateTimeLocal(end);
        });
    }
    if (btnShortcutWeek) {
        btnShortcutWeek.addEventListener('click', () => {
            const start = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
            const end = new Date();
            if (exportDateFrom) exportDateFrom.value = formatToDateTimeLocal(start);
            if (exportDateTo) exportDateTo.value = formatToDateTimeLocal(end);
        });
    }

    // --- Standard Event Listeners ---
    if (deviceSelect) {
        deviceSelect.addEventListener('change', e => {
            state.selectedDevice = e.target.value;
            loadStats();
            loadHistory();
        });
    }

    if (timeRangeSelect) {
        timeRangeSelect.addEventListener('change', e => {
            state.timeRange = e.target.value;
            loadHistory();
        });
    }

    if (tableLimitSelect) {
        tableLimitSelect.addEventListener('change', e => {
            state.limit = parseInt(e.target.value, 10) || 50;
            loadHistory();
        });
    }

    if (btnRefresh) {
        btnRefresh.addEventListener('click', () => {
            btnRefresh.classList.add('animate-spin');
            Promise.all([loadDevices(), loadStats(), loadHistory()]).finally(() => {
                setTimeout(() => btnRefresh.classList.remove('animate-spin'), 600);
            });
        });
    }

    if (themeToggleBtn) {
        themeToggleBtn.addEventListener('click', toggleTheme);
    }

    liveToggleBtn.addEventListener('click', () => {
        state.isLive = !state.isLive;
        if (state.isLive) {
            liveToggleBtn.className = 'h-8 flex items-center gap-2 px-3 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-500/30 hover:bg-emerald-100 dark:hover:bg-emerald-500/20 transition-all shadow-xs cursor-pointer whitespace-nowrap';
            liveToggleBtn.innerHTML = '<span class="relative flex h-2 w-2 shrink-0"><span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span><span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span></span><span>Ao Vivo</span>';
            connectSSE();
        } else {
            liveToggleBtn.className = 'h-8 flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-700/50 border border-transparent transition-all cursor-pointer whitespace-nowrap';
            liveToggleBtn.innerHTML = '<span class="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500 shrink-0"></span><span>Pausado</span>';
            if (state.eventSource) {
                state.eventSource.close();
            }
            sseStatusBadge.textContent = 'Pausado';
            sseStatusBadge.className = 'px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700';
        }
    });

    // --- Initial Boot ---
    applyTheme(currentTheme, false);
    switchTab('dashboard');
    initCharts();
    loadDevices();
    loadStats();
    loadHistory();
    connectSSE();

    // Auto-refresh stats every 30s
    setInterval(() => {
        if (state.isLive) {
            loadStats();
        }
    }, 30000);

    // Debounced window resize handler for clean mobile orientation changes
    let resizeTimer = null;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            Object.values(state.charts).forEach(chart => {
                if (chart && typeof chart.resize === 'function') {
                    chart.resize();
                }
            });
        }, 150);
    });

    // Touch/Click to display options only when tapping/clicking a chart card
    let activeChartTimer = null;
    let lastChartTouchTime = 0;

    document.querySelectorAll('.glass-card').forEach(card => {
        const chartEl = card.querySelector('[id^="chart"]');
        if (!chartEl) return;

        const handleChartActivation = (e) => {
            if (e.type === 'touchstart') {
                lastChartTouchTime = Date.now();
            } else if (e.type === 'click' && Date.now() - lastChartTouchTime < 600) {
                return; // suppress duplicate synthetic click from mobile touch
            }

            // Do not dismiss or toggle if tapping directly on toolbar buttons or dropdowns
            if (e.target.closest('.apexcharts-toolbar') || e.target.closest('.apexcharts-menu')) return;

            const wasActive = card.classList.contains('chart-active');
            document.querySelectorAll('.glass-card.chart-active').forEach(c => {
                c.classList.remove('chart-active');
            });

            if (!wasActive) {
                card.classList.add('chart-active');
                clearTimeout(activeChartTimer);
                activeChartTimer = setTimeout(() => {
                    card.classList.remove('chart-active');
                }, 8000);
            }
        };

        card.addEventListener('click', handleChartActivation);
        card.addEventListener('touchstart', handleChartActivation, { passive: true });
    });

    // Tap/Click outside to dismiss options
    const dismissActiveCharts = (e) => {
        if (!e.target.closest('.glass-card')) {
            document.querySelectorAll('.glass-card.chart-active').forEach(c => {
                c.classList.remove('chart-active');
            });
        }
    };
    document.addEventListener('click', dismissActiveCharts);
    document.addEventListener('touchstart', dismissActiveCharts, { passive: true });
});
