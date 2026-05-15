FROM node:20

RUN apt-get update && apt-get install -y ffmpeg espeak

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY index.js .

CMD ["node", "index.js"]
