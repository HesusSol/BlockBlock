const express = require('express');
const cors = require('cors');
require('dotenv').config({ path: './config.env' });

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors({
    origin: [
        'http://localhost:3000',
        'http://127.0.0.1:5500',
        'http://localhost:5500',
        process.env.FRONTEND_URL
    ].filter(Boolean),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());

// Routes
const walletRoutes = require('./routes/wallet');
app.use('/api/wallet', walletRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        network: process.env.SOLANA_NETWORK,
        timestamp: new Date().toISOString()
    });
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        message: 'Hood Fight Backend API',
        version: '1.0.0',
        network: process.env.SOLANA_NETWORK,
        endpoints: {
            health: '/health',
            walletBalance: '/api/wallet/:address/balance',
            tokenInfo: '/api/wallet/token/info',
            verifyTransaction: '/api/wallet/transaction/verify',
            createBet: '/api/wallet/bet/create',
            submitBet: '/api/wallet/bet/submit',
            sendPayout: '/api/wallet/payout/send',
            appBalance: '/api/wallet/app/balance'
        }
    });
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server Error:', error);
    res.status(500).json({
        success: false,
        error: 'Internal server error'
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found'
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Hood Fight Backend running on port ${PORT}`);
    console.log(`📡 Network: ${process.env.SOLANA_NETWORK}`);
    console.log(`🔗 RPC URL: ${process.env.SOLANA_RPC_URL}`);
    console.log(`🪙 Token Mint: ${process.env.BETTING_TOKEN_MINT}`);
});

module.exports = app;
