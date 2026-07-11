const https = require('https');
const url = 'https://api.geoapify.com/v2/places?categories=healthcare.hospital&filter=circle:0,0,30000&limit=1&apiKey=cff5812423a24940998e85c053412d01';
console.log(url);
https.get(url, (res) => {
  console.log('status', res.statusCode);
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    console.log(data.substring(0, 1000));
  });
}).on('error', (e) => {
  console.error('ERR', e);
});
