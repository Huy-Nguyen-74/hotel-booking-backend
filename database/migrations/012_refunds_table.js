exports.up = (pgm) => {
    pgm.createTable('refunds', {
        id: {type: 'SERIAL', primaryKey: true},
        payment_id: {type: 'INTEGER', notNull: true, references: 'payments_v2(id)'},
        stripe_refund_id: {type: 'VARCHAR', unique: true},
        idempotency_key: {type: 'VARCHAR(255)', notNull: true, unique: true},
        refund_amount: {type: 'INTEGER', notNull: true, check: 'refund_amount > 0'},
        currency: {type: 'VARCHAR(3)', notNull: true},
        created_by: {type: 'INTEGER', references: 'users(id)'},
        created_at: {type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('now()')},
        updated_at: {type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('now()')},
        refund_status: {type: 'VARCHAR', notNull: true, check: "refund_status IN ('SUCCEEDED', 'PENDING', 'FAILED', 'CANCELLED')"}
    });

    pgm.addConstraint('refunds', 'payment_id_currency_FK', {
        foreignKeys: {
            columns: ['payment_id', 'currency'],
            references: 'payments_v2(id, currency)'
        }
    });
};

exports.down = (pgm) => {
    pgm.dropTable('refunds');
};

