try {
    const mod = await import('./server.js');
    // Give it time to initialize
    await new Promise(r => setTimeout(r, 3000));
    console.log('Server started successfully');
    process.exit(0);
} catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
}