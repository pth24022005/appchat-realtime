# Sử dụng Node.js phiên bản nhẹ (Alpine)
FROM node:20-alpine

# Thiết lập thư mục làm việc bên trong container
WORKDIR /app

# Copy file package.json trước để cài thư viện (Tận dụng Docker Cache)
COPY package*.json ./

# Cài đặt tất cả dependencies (bao gồm cả nodemon nếu có trong devDependencies)
RUN npm install

# Copy toàn bộ code nguồn vào trong container
COPY . .

# Mở port (Dòng này chỉ mang tính tài liệu, Compose sẽ quyết định port thật)
EXPOSE 5000 

# Lệnh mặc định (Sẽ bị ghi đè bởi docker-compose nếu dùng command: npm run dev)
CMD ["npm", "run", "dev"]