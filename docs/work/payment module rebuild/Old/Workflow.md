1. Business requirements and rules
2. API endpoint design
3. Database schema and migrations
4. Repository
5. Service
6. Controller
7. Routes
8. Integration tests



## **1. Business requirements and rules — Payment module**

### **Business requirements**

**Guests can:**

- Pay for their bookings.
- View individual payments and their full payment history.
- Cancel bookings and receive eligible refunds.

**Staff can:**

- Initiate payments on behalf of guests.
- View all guest payments and payment histories.
- Cancel bookings and initiate eligible refunds on behalf of guests.

### **Business rules**

**Payments**

- Guests can only access and pay for their own bookings.
- Staff can access all guest payment records.
- Cancelled bookings cannot be paid for.
- Duplicate successful payments must be prevented.
- Payment amounts must be determined by the backend, not the client.
- Payment status must reflect the payment provider's confirmed result.

**Cancellations and refunds**

- Free cancellation: At least 2 days before check-in — 100% refund.
- Late cancellation: Less than 2 days before check-in — 50% refund.
- Non-refundable bookings: No refund by default.
- No-show: No refund.
- Refunds cannot exceed the original payment amount.
- Duplicate refunds must be prevented.

### **Implementation scope**

- Use Stripe test mode without real financial transactions.
- Maintain realistic payment and refund workflows.
- Define cancellation policies within the system rather than imposing a universal deadline across all hotels.


## 2. API endpoint design

post('/payment', createPayment);
get('/payment', authenticateToken, authorizeRoles('guest', 'admin', 'staff'), viewPayment); // Use query to view one specific payment. Needs authentication, but anonymous guests can access with a special token after payment creation.
get('/allPayments', authenticateToken, authorizeRoles('guest', 'admin', 'staff'), viewPaymentHistory); // View all payment history. Guests only view their own whilst admin and staff can view all guests'.
post('/payment/cancel', authenticateToken, authorizeRoles('guest', 'admin', 'staff'),cancelPayment); // Cancel payment and proceed with refund policy confirmation. Needs authentication, though anonymous guests can still access with a special token after payment creation.

## 3. Database schema and migrations

### DB Schema — payments_v2
  Column	          Type	        Constraints
  id	             INTEGER	      PRIMARY KEY
  payment_intent	 VARCHAR	      UNIQUE, NOT NULL
  idempotency_key  VARCHAR(255)   UNIQUE, NOT NULL
  booking_id	     INTEGER	      FK, NOT NULL
  payment_amount	 INTEGER	      NOT NULL, CHECK (> 0)
  currency	       VARCHAR(3)	    NOT NULL
  created_by	     INTEGER	      FK, NULLABLE
  created_at	     TIMESTAMPTZ	  NOT NULL
  updated_at	     TIMESTAMPTZ	  NOT NULL
  payment_status	 VARCHAR	      NOT NULL, CHECK

設計・ビジネスルール
  重複決済防止
  - Stripe側：Idempotency Keyで重複処理を防止する。
  - DB側：payment_intentにUNIQUE制約を設定する。
  - 部分ユニークインデックスを使用し、同一予約におけるCANCELLED以外の決済を最大1件に制限する。

  決済金額・通貨
  - 通貨の最小単位を整数で保存する。
  - Stripe対応通貨のみ許可する。
  - Service層でbookingsから金額・通貨を取得する。
  - 新規・既存を問わず、決済前に金額・通貨の整合性を確認する。
  - 不一致の場合、決済処理・DB追加・更新を行わず、エラーを返してログを残す。
  - 決済時点の金額を履歴として保持する。

  ステータス管理
  - PENDING：既存の決済状況を確認する。
  - FAILED：同じPaymentIntentで再試行する。
  - SUCCEEDED：終端ステータス。
  - CANCELLED：終端ステータス。新規PaymentIntentの作成を許可する。

  正規化・返金管理
  - ゲスト情報はbookingsから取得する。
  - bookingsとpaymentsは一対多。
  - paymentsとrefundsは一対多。
  - 返金は別テーブルで管理し、SUCCEEDEDは変更しない。

※ 金額型はINTEGERを採用。Booking.com内部の設計は未確認。

### DB Schema - refunds

COLUMN                TYPE              CONSTRAINTS

id                    SERIAL            PRIMARYKEY
payment_id            INTEGER           NOTNULL, FK(payments_v2(id))
stripe_refund_id      VARCHAR           UNIQUE
idempotency_key       VARCHAR(255)      NOTNULL, UNIQUE
refund_amount         INTEGER           NOTNULL, CHECK: > 0
currency              VARCHAR(3)        NOTNULL
created_by            INTEGER           FK(users(id))
created_at            TIMESTAMPTZ       NOTNULL, DEFAULT(now)
updated_at            TIMESTAMPTZ       NOTNULL, DEFAULT(now)
refund_status         VARCHAR           NOTNULL, CHECK: IN ('SUCCEEDED', 'PENDING', 'FAILED', 'CANCELLED')

設計・ビジネスルール
  - 合計返金額は決済金額を超えない
  - 行ロック・トランザクション・冪等性キーは設計・ビジネスルールの欄で実行する。
  - 金額超過の判定には、まだ成功する可能性のある返金をすべて含める。

追加設定：
  - payments_v2テーブルの冪等性キーを追加する
  - 複合外部キー：テーブルレベルで FOREIGN KEY (payment_id, currency) REFERENCES payments_v2(id, currency) を設定する。また、payments_v2側にもUNIQUE(id, currency)を設定。
  - また、金額超過の判定には、SUCCEEDED だけでなく PENDING の返金額も含めよう。まず、payment rowをロックし、既存の返金額と今回の返金リクエストの合計額を計算し、決済額を超えない場合、ステータスをPENDINGとする行を投入。後で、Stripeとの取引のステータスと結果を基づき、DB行のステータスを更新。
  - PENDING行を保存したら、トランザクションをコミットして（行ロックを外す）からStripeを呼び出す。





