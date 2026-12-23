# egg gallery (Supabase Database + Storage)

Tách riêng từ sketch `egg.html` của [ykob/sketch-threejs](https://github.com/ykob/sketch-threejs), kết hợp **Infinite Slider (GSAP)** bên trong quả trứng và lưu toàn bộ ảnh lên **Supabase (Postgres Database + Storage)** để nhiều người dùng cùng xem và thêm/xoá ảnh mà không lưu file trên máy.

## Cấu hình Supabase (làm 1 lần, mất ~2 phút)

1. Tạo project miễn phí tại [supabase.com](https://supabase.com).
2. Vào **SQL Editor -> New query**, dán toàn bộ nội dung file [supabase-setup.sql](supabase-setup.sql) rồi bấm **Run** (sẽ tự tạo bảng `egg_images`, bucket `egg-gallery` và quyền đọc/ghi).
3. Vào **Project Settings -> API**, copy:
   - `Project URL` -> `VITE_SUPABASE_URL`
   - `anon public key` -> `VITE_SUPABASE_ANON_KEY`
4. Nếu chạy local: tạo file `.env` từ `.env.example` và điền 2 giá trị trên.
5. Nếu deploy lên **Vercel / Netlify**: thêm 2 biến môi trường `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY` trong phần **Environment Variables** rồi deploy (Build command: `npm run build`, Output directory: `dist`).

## Chạy thử trên máy

```bash
cd d:\3d\egg
npm install
npm run dev
```

Build bản tĩnh:

```bash
npm run build
```
