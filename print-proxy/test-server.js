try {
    import('./server.js');
    setTimeout(() => process.exit(0), 3000);
} catch (e) {
    console.error(e);
    process.exit(1);
}