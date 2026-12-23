exports.up = (pgm) => {
    pgm.createTable('payments_v2', {
        id: {type: 'serial', primaryKey: true},
        payment_intent: {type: 'varchar', unique: true, notNull: true},
        booking_id: {type: 'integer', references: 'bookings(id)', notNull: true},
        payment_amount: {type: 'integer', notNull: true, check: 'payment_amount > 0'},
        currency: {type: 'varchar(3)', notNull: true},
        created_by: {type: 'integer', references: 'users(id)'},
        created_at: {type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('now()')},
        updated_at: {type: 'TIMESTAMPTZ', notNull: true, default: pgm.func('now()')},
        payment_status: {type: 'varchar', notNull: true, check: "payment_status in ('SUCCEEDED', 'PENDING', 'FAILED', 'CANCELLED')"}
    });

    pgm.createFunction(
        'update_payment_timestamp', 
        [], 
        {returns: 'trigger', language: 'plpgsql'},
        `BEGIN
            NEW.updated_at := now();
            RETURN NEW;
        END;`
    );

    pgm.createTrigger(
        'payments_v2',
        'payment_before_update_trigger',
        {when: 'BEFORE', operation: 'UPDATE', level: 'ROW', function: 'update_payment_timestamp'},
    );
};

exports.down = (pgm) => {
    pgm.dropTrigger('payments_v2', 'payment_before_update_trigger');
    pgm.dropFunction('update_payment_timestamp', []);
    pgm.dropTable('payments_v2');
};

