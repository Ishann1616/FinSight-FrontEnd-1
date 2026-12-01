import { useState, useEffect } from 'react'
import axios from 'axios'
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid } from 'recharts'
const API_URL = process.env.REACT_APP_API_URL || "http://localhost:8000";


const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function parseDate(value) {
    const legacy = /^(\d{1,2})([A-Za-z]{3}),(\d{4})$/.exec(value)
    if (legacy) {
        const [, day, month, year] = legacy
        const index = monthNames.indexOf(month)
        return index === -1 ? null : new Date(Number(year), index, Number(day))
    }

    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    if (!iso) return null
    const [, year, month, day] = iso
    return new Date(Number(year), Number(month) - 1, Number(day))
}

function monthKey(date) {
    return date.getFullYear() * 12 + date.getMonth()
}

function Dashboard() {
    const [balance, setBalance] = useState(0)
    const [summary, setSummary] = useState({})
    const [transactions, setTransactions] = useState([])
    const [monthLabel, setMonthLabel] = useState(null)
    const [forecast, setForecast] = useState(null)
    const [loading, setLoading] = useState(true)

    const totalSpend = Object.values(summary).reduce((sum, val) => sum + val, 0)

    const chartData = Object.entries(summary).map(([name, value]) => ({ name, value }))
    const COLORS = ['#0071E3', '#006039', '#34C759', '#FF9500', '#FF3B30', '#AF52DE']

    const datedTransactions = transactions
        .map(transaction => ({ ...transaction, parsedDate: parseDate(transaction.date) }))
        .filter(transaction => transaction.parsedDate !== null)
        .sort((a, b) => b.parsedDate - a.parsedDate)
    const latestDate = datedTransactions[0]?.parsedDate
    const monthTotals = new Map()

    for (const transaction of datedTransactions) {
        if (transaction.category === 'Pass-Through') continue
        const month = monthKey(transaction.parsedDate)
        monthTotals.set(month, (monthTotals.get(month) || 0) + transaction.amount)
    }

    const monthlyData = latestDate ? Array.from({ length: 6 }, (_, index) => {
        const date = new Date(latestDate.getFullYear(), latestDate.getMonth() - 5 + index, 1)
        return {
            month: date.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
            spend: monthTotals.get(monthKey(date)) || 0,
        }
    }) : []

    const recentTransactions = datedTransactions.slice(0, 10)

    useEffect(() => {
        const fetchDashboardData = async () => {
            const token = localStorage.getItem('token')
            const headers = { Authorization: `Bearer ${token}` }

            try {
                const [meRes, summaryRes, transRes, monthRes, forecastRes] = await Promise.all([
                    axios.get(`${API_URL}/auth/me`, { headers }),
                    axios.get(`${API_URL}/transactions/summary`, { headers }),
                    axios.get(`${API_URL}/transactions/`, { headers }),
                    axios.get(`${API_URL}/transactions/latest-month`, { headers }).catch(() => null),
                    axios.get(`${API_URL}/predict/next-months`, { headers }).catch(() => null)
                ])

                setBalance(meRes.data.current_balance || 0)
                setSummary(summaryRes.data)
                setTransactions(transRes.data)
                setMonthLabel(monthRes ? monthRes.data.label : null)
                setForecast(forecastRes && !forecastRes.data.message ? forecastRes.data.predicted_total : null)
            } catch (error) {
                console.log(error)
            } finally {
                setLoading(false)
            }
        }

        fetchDashboardData()
    }, [])

    if (loading) {
        return <div className="min-h-screen bg-white p-8 text-sm text-gray-400">Loading...</div>
    }

    return (
        <div className="min-h-screen bg-white p-8">
            <div className="grid grid-cols-3 gap-4 mb-8">
                <div className="bg-gray-100 rounded-xl p-5">
                    <p className="text-sm text-gray-400 mb-1">Current balance</p>
                    <p className="text-2xl font-semibold text-gray-900">₹{balance.toLocaleString()}</p>
                </div>
                <div className="bg-gray-100 rounded-xl p-5">
                    <p className="text-sm text-gray-400 mb-1">
                        {monthLabel ? `Spend in ${monthLabel}` : "This month's spend"}
                    </p>
                    <p className="text-2xl font-semibold text-gray-900">₹{totalSpend.toLocaleString()}</p>
                </div>
                <div className="bg-gray-100 rounded-xl p-5">
                    <p className="text-sm text-gray-400 mb-1">Forecasted next month</p>
                    <p className="text-2xl font-semibold text-gray-900">
                        {forecast !== null ? `₹${forecast.toLocaleString()}` : "Not enough data"}
                    </p>
                </div>
            </div>
            <div className="bg-gray-100 rounded-xl p-5 mb-8" style={{ height: 300 }}>
                <p className="text-sm text-gray-400 mb-4">Spending by category</p>
                {chartData.length === 0 ? (
                    <p className="text-sm text-gray-400">No transactions this month yet</p>
                ) : (
                    <ResponsiveContainer width="100%" height="90%">
                        <PieChart>
                            <Pie data={chartData} dataKey="value" nameKey="name" innerRadius={60} outerRadius={90} paddingAngle={2}>
                                {chartData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip />
                        </PieChart>
                    </ResponsiveContainer>
                )}
            </div>
            <div className="bg-gray-100 rounded-xl p-5 mb-8" style={{ height: 300 }}>
                <p className="text-sm text-gray-400 mb-4">6-month spend comparison</p>
                {monthlyData.length === 0 ? (
                    <p className="text-sm text-gray-400">No transactions yet</p>
                ) : (
                <ResponsiveContainer width="100%" height="90%">
                    <BarChart data={monthlyData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis dataKey="month" stroke="#9ca3af" fontSize={12} />
                        <YAxis stroke="#9ca3af" fontSize={12} />
                        <Tooltip />
                        <Bar dataKey="spend" fill="#0071E3" radius={[4, 4, 0, 0]} />
                    </BarChart>
                </ResponsiveContainer>
                )}
            </div>
            <div className="bg-gray-100 rounded-xl p-5">
                <p className="text-sm text-gray-400 mb-4">Recent transactions</p>
                {recentTransactions.length === 0 ? (
                    <p className="text-sm text-gray-400">No transactions yet</p>
                ) : (
                    <div className="space-y-2">
                        {recentTransactions.map((t) => (
                            <div key={t.id} className="flex items-center justify-between py-2 border-b border-gray-200 last:border-0">
                                <div>
                                    <p className="text-sm font-medium text-gray-900">{t.merchant}</p>
                                    <p className="text-xs text-gray-400">{t.category} · {t.date}</p>
                                </div>
                                <p className="text-sm font-semibold text-gray-900">₹{t.amount.toLocaleString()}</p>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
}

export default Dashboard
