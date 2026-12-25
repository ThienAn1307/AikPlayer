# AikPlayer

Trình phát nhạc/video kiểu PotPlayer, có lặp đoạn A-B — dùng cho giảng dạy và luyện nghe.

Dự án có **2 phiên bản**. Nếu máy Mac của bạn không cài gì cho lập trình, hãy dùng **Bản 1**.

---

## Bản 1 — `AikPlayer.html` (khuyên dùng cho macOS, không cần cài gì)

Toàn bộ ứng dụng nằm gọn trong **một file duy nhất**: [AikPlayer.html](AikPlayer.html).
Không cần cài Node.js, không cần Terminal, không cần quyền quản trị.

### Cách chuyển sang MacBook

Chọn 1 trong các cách sau để đưa **duy nhất file `AikPlayer.html`** sang Mac:

- **AirDrop** — nhanh nhất nếu bạn có sẵn iPhone/máy Mac khác
- **iCloud Drive / Google Drive / Dropbox** — tải file lên, rồi tải về trên Mac
- **USB** — chép file vào USB rồi cắm sang Mac
- **Tự gửi email cho chính mình** — đính kèm file, mở mail trên Mac rồi tải về

### Cách sử dụng trên Mac

1. **Double-click** vào file `AikPlayer.html` → Safari tự mở ứng dụng lên.
2. Nhấn nút **📁 Mở thư mục** ở góc trên bên phải, chọn thư mục chứa các file MP3.
   (Safari sẽ hỏi xác nhận "Upload" — chọn **Upload** là được. File **không** hề được gửi
   đi đâu cả, mọi thứ chạy hoàn toàn trong máy bạn.)
3. Hoặc đơn giản hơn: **kéo thả** file/thư mục nhạc thẳng vào cửa sổ.
4. **Double-click vào một bài trong Playlist** để phát bài đó.
5. Muốn nối thêm file: nhấn **➕ Thêm** trên bảng Playlist, hoặc thả file/thư mục vào bảng đó.
   Thả vào chỗ khác trong cửa sổ thì danh sách cũ được thay bằng danh sách mới.

> **Mẹo:** kéo file `AikPlayer.html` vào thanh Dock hoặc bấm `Cmd + D` để lưu vào Bookmark,
> lần sau mở nhanh hơn. Nếu Safari gặp trục trặc, chuột phải vào file →
> **Open With → Google Chrome** cũng chạy y hệt.

---

## Bản 2 — Ứng dụng Electron (cần cài Node.js)

Bản này chạy **đúng cùng một file** `AikPlayer.html` trong một cửa sổ ứng dụng riêng, nên
tính năng và chất lượng âm thanh giống hệt bản 1 — chỉ khác là có cửa sổ riêng thay vì
chạy trong trình duyệt.

```bash
cd AudioApp
npm install
npm start
```

### Đóng gói thành `.dmg` để gửi cho người khác

Bản build chỉ tạo được trên macOS. Không có máy Mac thì để GitHub Actions làm: workflow
**Build macOS** tự chạy mỗi khi đẩy code lên, rồi mở thử app trên cả máy Mac chip Apple lẫn Intel.
Vào tab **Actions → Build macOS →** lần chạy mới nhất, tải mục **AikPlayer-mac** (file zip chứa `.dmg`).

Có máy Mac thì chạy `npm run dist:mac`, kết quả nằm trong thư mục `dist/`.

### Hướng dẫn cho người nhận

File `.dmg` chạy trên cả Mac chip Apple và Mac Intel, macOS 11 trở lên. App không có chữ ký trả phí
của Apple, nên **lần mở đầu tiên** macOS sẽ chặn và cần cho phép bằng tay:

1. Mở file `.dmg`, kéo **AikPlayer** vào thư mục **Applications**.
2. Mở AikPlayer. macOS báo không xác minh được app → nhấn **Done** (đừng nhấn *Move to Trash*).
3. Vào **System Settings → Privacy & Security**, kéo xuống mục Security, nhấn **Open Anyway**
   cạnh dòng nhắc tới AikPlayer, rồi nhập mật khẩu máy.
4. Từ lần sau mở như app bình thường.

Trên macOS 14 trở về trước có thể làm nhanh hơn: chuột phải vào app → **Open** → **Open**.

---

## Phím tắt (cả hai bản)

| Phím | Chức năng |
|---|---|
| `Space` | Phát / Tạm dừng |
| `←` / `→` | Tua 5 giây |
| `Cmd` + `←` / `→` | Tua 30 giây |
| `Shift` + `←` / `→` | Tua 1 phút |
| `↑` / `↓` | Âm lượng ±5% |
| `[` | Đặt **điểm A** (đầu đoạn lặp) |
| `]` | Đặt **điểm B** (cuối đoạn lặp) |
| `\` | Hủy lặp A-B |
| `F` hoặc `Enter` | Toàn màn hình |
| `M` | Tắt tiếng |
| `O` / `D` | Mở file / Mở thư mục |
| `L` / `P` | Ẩn hiện Playlist / Control Panel |
| `B` / `N` (hoặc `PageUp` / `PageDown`) | Bài trước / Bài sau |
| `C` / `X` | Tăng / Giảm tốc độ **0.1×** mỗi lần |
| `Z` | Đặt lại tốc độ về 1.0× |
| `V` | Bật/tắt **Giữ cao độ** (xem mục dưới) |

## Phát chậm: giữ nguyên cao độ mà tiếng vẫn sạch

Tốc độ phát chỉnh theo bước **0.1×**, trong khoảng **0.5× – 2.0×**. Tốc độ hiện tại luôn
hiển thị ở góc phải thanh điều khiển; bấm vào đó để về ngay 1.0×.

Bộ co giãn thời gian sẵn có của trình duyệt làm **nhoè tiếng** khi phát chậm. Vì vậy với file
nhạc, ứng dụng không dùng nó nữa mà tự cài thuật toán **WSOLA** (thuật toán mà mpv và VLC
dùng) chạy trong AudioWorklet — API chuẩn của Safari.

Kết quả đo trên âm thanh thật do ứng dụng phát ra (tỉ lệ tiếng lem vào vùng đáng lẽ im lặng,
chuẩn đối chiếu 25%, càng thấp càng sạch):

| Tốc độ | AikPlayer (WSOLA) | Trình duyệt |
|---|---|---|
| 0.7× | **23.1% / 24.5%** — sạch | 32.7% / 32.9% — nhoè rõ |
| 0.5× | **27.1% / 26.5%** — sạch | 29.6% / 30.1% — nhoè |
| 1.0× | 26.4% — chép thẳng, không biến đổi | — |

*(hai số = tín hiệu tone / tín hiệu nhiễu trắng mô phỏng phụ âm)*

Nhờ đó bạn cứ để **Giữ cao độ BẬT** ở mọi tốc độ: giọng đọc vẫn đúng cao độ gốc mà không rè.
Ở đúng 1.0× dữ liệu được chép thẳng nên không hề bị thuật toán nào đụng vào.

Nút **“Giữ cao độ”** (⚙ Control Panel → Playback, hoặc phím `V`) khi **TẮT** sẽ chuyển sang
đổi tần số lấy mẫu — giọng trầm/cao theo tốc độ như băng cassette. Lựa chọn được ghi nhớ
cho lần mở sau. Đổi bài không làm mất tốc độ đang chọn.

Nhãn **Bộ xử lý** trong ⚙ Control Panel → Audio cho biết đang dùng bộ nào:

- **Chất lượng cao (WSOLA)** — file nhạc, thuật toán tự cài.
- **Bộ giải mã hệ thống** — file video, hoặc file nhạc quá lớn (trên 300 MB) / định dạng
  không giải mã được. Riêng trường hợp này, phát chậm vẫn có thể rè và tắt “Giữ cao độ” là
  cách khắc phục.

## Lặp đoạn A-B — dấu hiệu nhận biết

Khi luyện nghe một đoạn ngắn, bạn sẽ thấy rõ mình đã cắt đúng chưa:

1. Nhấn **A** → cờ vàng chữ **A** cắm lên thanh tua, ô thời gian sáng vàng.
2. Nhấn **B** → cờ **B** xuất hiện, **cả đoạn A→B được tô vàng** trên thanh tua,
   và đèn báo chuyển từ `A·B` (xám) sang **`LOOP` nhấp nháy vàng**.
3. Nhấn **Undo** để hủy.

Nếu đặt điểm B nhầm trước điểm A, ứng dụng sẽ báo lỗi rõ ràng thay vì im lặng bỏ qua.

## Định dạng hỗ trợ

Dùng bộ giải mã của trình duyệt (bản 1) hoặc của Electron (bản 2): MP3, M4A, AAC, WAV, FLAC, OGG,
MP4, MOV, M4V, WebM. Riêng AIFF và CAF chỉ phát được khi mở bản 1 bằng Safari.

**WMA** (v1/v2) do app tự giải mã, vì Safari và Chrome đều không đọc được. App nhận diện theo nội dung
file, nên file WMA bị đổi đuôi thành `.mp3` vẫn phát bình thường. WMA Pro, Lossless, Voice và file có
khóa bản quyền (DRM) thì chưa hỗ trợ; app sẽ báo rõ lý do. Bộ giải mã viết lại theo FFmpeg (LGPL 2.1+).

File MKV/HEVC có thể không phát được — đó là giới hạn của trình duyệt, không phải lỗi ứng dụng.

## Riêng tư

Mọi thứ chạy hoàn toàn trong máy bạn. Ứng dụng không kết nối mạng, không gửi file đi đâu,
không thu thập dữ liệu. Chỉ có mức âm lượng và lựa chọn “Giữ cao độ” được lưu lại trên máy.
