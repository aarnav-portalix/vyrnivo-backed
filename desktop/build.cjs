const fs=require('node:fs');
const esbuild=require('esbuild');
fs.mkdirSync('desktop-dist',{recursive:true});
esbuild.buildSync({entryPoints:['desktop/App.jsx'],bundle:true,minify:true,outfile:'desktop-dist/app.js',define:{'process.env.NODE_ENV':'"production"'},target:'chrome100'});
fs.copyFileSync('desktop/index.html','desktop-dist/index.html');
fs.copyFileSync('src/vyrnivo-mark.svg','desktop-dist/favicon.svg');
