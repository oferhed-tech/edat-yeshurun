'use strict';
const SITE = 'https://oferhed-tech.github.io/edat-yeshurun/';
const retry = () => { location.href = SITE; };
document.getElementById('retry').addEventListener('click', retry);
setTimeout(retry, 20000);
