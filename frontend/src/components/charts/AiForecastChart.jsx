import React from 'react';
import { 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  LineChart,
  Line,
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid,
  Legend
} from 'recharts';

const CustomForecastTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    const item = payload[0].payload;
    return (
      <div style={{
        backgroundColor: '#0F223D',
        color: '#FFFFFF',
        padding: '0.75rem 1rem',
        borderRadius: '8px',
        border: '1px solid #7C3AED',
        fontSize: '0.82rem',
        boxShadow: '0 0 20px rgba(124, 58, 237, 0.3)'
      }}>
        <div style={{ fontWeight: 700, color: '#C084FC', marginBottom: '4px' }}>{label} Forecast</div>
        <div>Predicted Demand: <strong>{item.predicted_demand} units</strong></div>
        <div style={{ color: '#94A3B8', fontSize: '0.75rem' }}>Bounds: {item.lower_bound} - {item.upper_bound} units</div>
        <div style={{ color: '#00C4FF', fontSize: '0.75rem', marginTop: '2px' }}>Confidence: {item.confidence}</div>
        {item.standard_error && (
          <div style={{ color: '#CBD5E1', fontSize: '0.72rem' }}>Std Error (RSE): ±{item.standard_error}</div>
        )}
      </div>
    );
  }
  return null;
};

const CustomActualVsPredTooltip = ({ active, payload, label }) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        backgroundColor: '#0F223D',
        color: '#FFFFFF',
        padding: '0.75rem 1rem',
        borderRadius: '8px',
        border: '1px solid #0284c7',
        fontSize: '0.82rem'
      }}>
        <div style={{ fontWeight: 700, color: '#38BDF8', marginBottom: '4px' }}>{label} Model Evaluation</div>
        {payload.map((entry, index) => (
          <div key={`item-${index}`} style={{ color: entry.color, marginBottom: '2px' }}>
            {entry.name}: <strong>{entry.value} units</strong>
          </div>
        ))}
      </div>
    );
  }
  return null;
};

const AiForecastChart = ({ data = [], mode = 'forecast', actualVsPredicted = [] }) => {
  if (mode === 'actual_vs_predicted' && actualVsPredicted && actualVsPredicted.length > 0) {
    return (
      <div style={{ width: '100%', height: 260 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={actualVsPredicted} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis 
              dataKey="month" 
              tick={{ fill: '#64748B', fontSize: 11, fontWeight: 600 }} 
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
            />
            <YAxis 
              tick={{ fill: '#64748B', fontSize: 11 }} 
              axisLine={false}
              tickLine={false}
            />
            <Tooltip content={<CustomActualVsPredTooltip />} />
            <Legend wrapperStyle={{ fontSize: '0.78rem', paddingTop: '6px' }} />
            <Line 
              type="monotone" 
              dataKey="actual" 
              name="Actual Demand" 
              stroke="#0284C7" 
              strokeWidth={2.5} 
              dot={{ r: 3, fill: '#0284C7' }} 
            />
            <Line 
              type="monotone" 
              dataKey="predicted" 
              name="Model Fitted (OLS+Seasonal)" 
              stroke="#7C3AED" 
              strokeWidth={2} 
              strokeDasharray="4 4" 
              dot={{ r: 3, fill: '#7C3AED' }} 
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  }

  if (!data || data.length === 0) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>No forecast predictions generated.</div>;
  }

  return (
    <div style={{ width: '100%', height: 260 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
          <defs>
            <linearGradient id="aiBarGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#00C4FF" />
              <stop offset="100%" stopColor="#7C3AED" />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis 
            dataKey="month" 
            tick={{ fill: '#64748B', fontSize: 12, fontWeight: 600 }} 
            axisLine={{ stroke: '#CBD5E1' }}
            tickLine={false}
          />
          <YAxis 
            tick={{ fill: '#64748B', fontSize: 12 }} 
            axisLine={false}
            tickLine={false}
          />
          <Tooltip content={<CustomForecastTooltip />} />
          <Bar 
            dataKey="predicted_demand" 
            name="Predicted Demand"
            fill="url(#aiBarGrad)" 
            radius={[8, 8, 0, 0]}
            maxBarSize={50}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default AiForecastChart;
