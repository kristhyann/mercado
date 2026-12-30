process.env.CREDENTIALS_ENCRYPTION_KEY ||= Buffer.alloc(32, 7).toString('base64');
process.env.APP_URL ||= 'https://loja.teste';
