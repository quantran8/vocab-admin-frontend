# Vocab Flow Admin

Trang quản trị nội dung của Vocab Flow: từ vựng, duyệt nghĩa AI, bài luyện, catalog và người dùng.

React, Vite, TypeScript, Tailwind, shadcn/ui (Base UI), TanStack Query và Table, React Hook Form với zod. API nằm ở repo `vocab-backend`.

## Chạy ở local

Cần Node 22 trở lên, pnpm, và `vocab-backend` đang chạy.

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Vite chuyển tiếp `/api` sang `VITE_DEV_BACKEND` (mặc định `http://localhost:3000`), nên backend không cần CORS.

## Lệnh

| Lệnh | Việc |
|---|---|
| `pnpm dev` | Chạy dev server |
| `pnpm build` | Kiểm tra type và build ra `dist/` |
| `pnpm test` | Chạy test |
| `pnpm lint` | Chạy oxlint |

## Đăng nhập và quyền

- Đăng nhập bằng email và mật khẩu qua `/v1/auth/login` của backend. Tài khoản admin được tạo bằng `pnpm db:seed` ở backend và đăng nhập bằng tên `admin`.
- Quyền lấy từ `app_metadata.role` trong JWT: `editor` hoặc `admin`. Tài khoản khác thấy màn "không có quyền".
- Màn Người dùng chỉ dành cho `admin`, chỉ cấp hoặc gỡ được quyền `editor`, và cần `SUPABASE_SERVICE_ROLE_KEY` ở backend.
- Giao diện đọc role chỉ để ẩn hiện chức năng. Backend mới là nơi kiểm tra quyền.

## Âm thanh

IPA và audio thuộc về từng nghĩa (các nghĩa của cùng một từ có thể đọc khác nhau). Màn Âm thanh tạo audio hàng loạt qua `POST /admin/audio/generate` của backend: ElevenLabs đọc theo IPA, chọn được voice (mặc định là voice trong env backend), lưu trên Cloudflare R2, các nghĩa trùng IPA dùng chung một file. Chạy từng lượt tới khi hết phát âm thiếu audio; phát âm thiếu IPA phải thêm IPA trước. Trang chi tiết từ có nút nghe, tạo audio còn thiếu cho từ, và tạo lại audio cho từng phát âm. Mỗi phát âm có nút upload file audio (≤ 5 MB) thay cho audio ElevenLabs. Khi mọi nghĩa của từ có cùng IPA và audio theo từng accent, trang chi tiết gom thành một mục "Phát âm chung": sửa, upload, tạo audio hay xoá ở đó áp dụng cho mọi nghĩa; mỗi nghĩa vẫn có nút "Sửa riêng" để đổi IPA hoặc audio của riêng nghĩa đó; khi đã khác nhau, trang trở về hiển thị phát âm theo từng nghĩa. Tab Thiếu audio liệt kê phát âm chưa có audio. Tab Cần publish lại liệt kê nghĩa đang live còn phát audio cũ; publish lại ở đây chỉ thay IPA và audio trong bản live, không đẩy các chỉnh sửa khác chưa publish.

## Báo lỗi nội dung

Màn Báo lỗi nội dung (editor và admin) là hàng chờ báo cáo người học gửi từ thẻ học, bài luyện và chi tiết từ. Lọc theo trạng thái, lý do và nguồn; "Người báo" đếm số người học khác nhau đang báo cùng nội dung, lý do và locale. Trang chi tiết đặt bản người học đã thấy cạnh bản đang dùng (có thể đã sửa sau đó, không dùng làm bằng chứng). Đóng báo cáo (Đã xử lý hoặc Bỏ qua) cần ghi chú; mọi lần chuyển trạng thái đều được lưu kèm người thao tác. Báo cáo không tự sửa nội dung và không chấm lại điểm: sửa qua màn Từ vựng hoặc Bài luyện rồi publish như bình thường. Quy tắc đầy đủ ở `docs/content-reports.md` của backend.

## Bộ tranh

Màn Bộ tranh quản lý phần thưởng của thử thách ghép tranh, mỗi năm một bộ, thường 12 bức. Tạo bộ nháp, thêm từng bức (ảnh kéo thả ngay trong form, số mảnh 5/8/10/15, thứ tự vào khay chọn bằng cách bấm lần lượt từng mảnh trên ảnh đã cắt theo khuôn của app, tên ở 11 ngôn ngữ); ảnh vuông JPEG hoặc PNG từ 2048 px, tải lên R2 khi lưu, rồi chọn ngày ra mắt khi mục "Còn thiếu" đã trống. Bộ đã ra mắt chỉ sửa được tên và ảnh; khi người học đã chơi thì không đổi ngày hay rút về nháp được nữa. Luật đầy đủ ở `docs/daily-challenge.md` mục 6 của backend.

Quy tắc khoá và xoá nội dung nằm ở mục "Admin CRUD" trong `docs/DECISIONS.md` của backend.

## Deploy

### Vercel

Cấu hình nằm ở `vercel.json`: Vercel tự cài bằng pnpm, chạy `pnpm build`, phục vụ `dist/`.

- Trên Vercel (Settings → Environment Variables) đặt `VITE_API_BASE_URL=https://moneytogether.dpdns.org/service/vocab` (cùng backend production mà ios_app dùng). Biến này được nhúng lúc build, đổi xong phải redeploy.
- Trình duyệt gọi thẳng backend, nên domain admin phải nằm trong `CORS_ORIGINS` của backend (GitHub variable của repo backend, cách nhau bằng dấu phẩy, ví dụ `https://vocab-admin.vercel.app`).
- Mọi đường dẫn khác trả `index.html` để React Router xử lý. Giữ `VITE_BASE_PATH=/`.

### Máy chủ tĩnh khác

Build là file tĩnh, cấu hình bằng:

| Biến | Ví dụ production | Ý nghĩa |
|---|---|---|
| `VITE_API_BASE_URL` | `/service/vocab` | URL backend theo góc nhìn của trình duyệt |
| `VITE_BASE_PATH` | `/service/vocab-admin/` | Đường dẫn phục vụ app |

Máy chủ tĩnh phải trả `index.html` cho các đường dẫn không phải file. Nếu app ở khác origin với backend, thêm origin của app vào `CORS_ORIGINS` của backend.
