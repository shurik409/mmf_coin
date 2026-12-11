const fetch = require('node-fetch');
const jpeg = require('jpeg-js');
const readQrCode = require('jsqr');

async function readTelegramQr(bot, photo) {
    const file = new URL(await bot.getFileLink(photo.file_id));
    if (file.origin !== 'https://api.telegram.org') {
        throw new Error('Unexpected Telegram file host');
    }

    const response = await fetch(file, {
        redirect: 'error',
        size: 5 * 1024 * 1024,
        timeout: 10000
    });
    if (!response.ok) throw new Error('Could not download Telegram photo');

    const image = jpeg.decode(await response.buffer(), {
        maxResolutionInMP: 5,
        maxMemoryUsageInMB: 80
    });
    const pixels = new Uint8ClampedArray(image.data.buffer, image.data.byteOffset, image.data.byteLength);
    const code = readQrCode(pixels, image.width, image.height);
    return code ? code.data : null;
}

module.exports = readTelegramQr;
