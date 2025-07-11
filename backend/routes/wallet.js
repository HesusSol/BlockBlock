const express = require('express');
const SolanaService = require('../services/solanaService');

const router = express.Router();
const solanaService = new SolanaService();

// Get wallet balances (SOL + Token)
router.get('/:address/balance', async (req, res) => {
    try {
        const { address } = req.params;
        
        const [solBalance, tokenBalance] = await Promise.all([
            solanaService.getSolBalance(address),
            solanaService.getTokenBalance(address)
        ]);

        res.json({
            success: true,
            data: {
                walletAddress: address,
                solBalance: solBalance,
                tokenBalance: tokenBalance,
                tokenMint: process.env.BETTING_TOKEN_MINT
            }
        });
    } catch (error) {
        console.error('Error getting wallet balance:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get token metadata
router.get('/token/info', async (req, res) => {
    try {
        const decimals = await solanaService.getTokenDecimals();
        
        res.json({
            success: true,
            data: {
                mint: process.env.BETTING_TOKEN_MINT,
                decimals: decimals,
                symbol: 'TOKEN',
                name: 'Betting Token'
            }
        });
    } catch (error) {
        console.error('Error getting token info:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Verify transaction
router.post('/transaction/verify', async (req, res) => {
    try {
        const { txSignature } = req.body;
        
        if (!txSignature) {
            return res.status(400).json({
                success: false,
                error: 'Transaction signature is required'
            });
        }

        const result = await solanaService.verifyTransaction(txSignature);
        
        res.json({
            success: result.verified,
            data: result
        });
    } catch (error) {
        console.error('Error verifying transaction:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Send payout (admin only - should have authentication in production)
router.post('/payout/send', async (req, res) => {
    try {
        const { toWalletAddress, amount, memo } = req.body;
        
        if (!toWalletAddress || !amount) {
            return res.status(400).json({
                success: false,
                error: 'Wallet address and amount are required'
            });
        }

        const result = await solanaService.createPayoutTransaction(toWalletAddress, amount, memo);
        
        if (result.success) {
            // Log the payout for record keeping
            console.log(`Payout sent: ${amount} SOL to ${toWalletAddress}, TX: ${result.txSignature}`);
            if (memo) {
                console.log(`Memo: ${memo}`);
            }
        }

        res.json(result);
    } catch (error) {
        console.error('Error sending payout:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Place a bet (create transaction for user to sign)
router.post('/bet/create', async (req, res) => {
    try {
        const { fromWallet, hoodName, groupName, amount } = req.body;
        
        if (!fromWallet || !hoodName || !groupName || !amount) {
            return res.status(400).json({
                success: false,
                error: 'All fields are required: fromWallet, hoodName, groupName, amount'
            });
        }

        // Create transaction for the user to sign
        const result = await solanaService.createBetTransaction(fromWallet, amount, hoodName, groupName);
        
        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        console.error('Error creating bet transaction:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Submit signed betting transaction
router.post('/bet/submit', async (req, res) => {
    try {
        const { signedTransaction, betData } = req.body;
        
        if (!signedTransaction || !betData) {
            return res.status(400).json({
                success: false,
                error: 'Signed transaction and bet data are required'
            });
        }

        const result = await solanaService.submitSignedTransaction(signedTransaction, betData);
        
        if (result.success) {
            res.json({
                success: true,
                data: {
                    txSignature: result.txSignature,
                    betData: result.betData
                }
            });
        } else {
            res.json(result);
        }
    } catch (error) {
        console.error('Error submitting bet transaction:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Get app wallet balance
router.get('/app/balance', async (req, res) => {
    try {
        const tokenBalance = await solanaService.getAppWalletTokenBalance();
        const solBalance = await solanaService.getSolBalance(solanaService.appWalletKeypair.publicKey.toString());
        
        res.json({
            success: true,
            data: {
                appWallet: solanaService.appWalletKeypair.publicKey.toString(),
                tokenBalance: tokenBalance,
                solBalance: solBalance
            }
        });
    } catch (error) {
        console.error('Error getting app wallet balance:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Debug endpoint - check token account status
router.get('/:address/token-account-status', async (req, res) => {
    try {
        const { address } = req.params;
        
        const tokenAccountAddress = await solanaService.getTokenAccountAddress(address);
        const accountExists = await solanaService.checkTokenAccountExists(address);
        const tokenBalance = await solanaService.getTokenBalance(address);
        const tokenDecimals = await solanaService.getTokenDecimals();
        
        res.json({
            success: true,
            data: {
                walletAddress: address,
                tokenAccountAddress: tokenAccountAddress.toString(),
                accountExists: accountExists,
                tokenBalance: tokenBalance,
                tokenDecimals: tokenDecimals,
                tokenMint: process.env.BETTING_TOKEN_MINT
            }
        });
    } catch (error) {
        console.error('Error checking token account status:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

module.exports = router;
