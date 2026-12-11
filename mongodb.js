const MongoClient = require('mongodb').MongoClient;
const uri = "mongodb+srv://shuri409:Sashathisisi1@mmfcoins-i1asg.azure.mongodb.net/test?retryWrites=true";
const crypto = require('crypto');
// const client = new MongoClient(uri, { useNewUrlParser: true });
// client.connect(err => {
//     if(err) console.log(err);
//     const collection = client.db("mmfcoins").collection("users.balance");
//     // collection.insertOne({
//     //     id: 'test',
//     //     balance: 10
//     // })
//     collection.
//     collection.findOne({id: 'asd'})
//         .then(data => console.log(data));


//     // perform actions on the collection object
//     client.close();
// });



function newUser(userId, from) {
    return {
        _id: String(userId),
        id: String(userId),
        firstName: from.first_name,
        lastName: from.last_name,
        userName: from.username,
        balance: 0,
        operations: [{ type: 'Create', time: new Date().toString() }]
    };
}

async function setNewUser(userId, users, from) {
    const data = newUser(userId, from);
    const result = await users.findOneAndUpdate(
        { _id: data._id },
        { $setOnInsert: data },
        { upsert: true, returnOriginal: false }
    );
    return result.value;
}

const getBalance = async (userId, from) =>{
    console.log(1, userId);

    userData = await new Promise((res, rej) => {
        client = new MongoClient(uri, { useNewUrlParser: true })
        client.connect(async err => {
            if(err) console.log(err);
            let balance = await getBalanceFromClient(client, userId, from);
            await client.close();
            res(balance);
        })
    });

    return userData;
}

const getBalanceFromClient = async (client, userId, from) => {
    const userColection = client.db("mmfcoins").collection("users.balance");
    let data = await userColection.findOne({id: `${userId}`});
    let balance;

    if(data){
        console.log('user founded');
        balance = data;
    } else {
        let newUser = await setNewUser(userId, userColection, from);
        console.log('user created');
        balance = newUser;
    }
    return balance;
}


const addToBalance = async (userId, qrHash, from) => {
    const client = await MongoClient.connect(uri, { useNewUrlParser: true });
    const session = client.startSession();
    try {
        const db = client.db('mmfcoins');
        const codes = db.collection('qrcodes');
        const users = db.collection('users.balance');
        const redeem = async () => {
            const code = await codes.findOne({ id: qrHash }, { session });
            if (!code || !/^-?\d+$/.test(String(code.value)) || !Number.isSafeInteger(Number(code.value))) {
                return { added: false, text: 'Недействительный QR-код' };
            }
            if (code.activated !== false) {
                return { added: false, text: 'Этот QrCode уже использовался' };
            }

            const existing = await users.findOne({ id: String(userId) }, { session });
            const user = existing || newUser(userId, from);
            const count = Number(code.value);
            if (!Number.isSafeInteger(user.balance + count)) {
                return { added: false, text: 'Недопустимое изменение баланса' };
            }

            const claimed = await codes.updateOne(
                { _id: code._id, activated: false }, { $set: { activated: true } }, { session }
            );
            if (claimed.modifiedCount !== 1) {
                return { added: false, text: 'Этот QrCode уже использовался' };
            }

            const operation = { type: `Change balance on ${count}`, time: new Date().toString() };
            if (existing) {
                await users.updateOne(
                    { _id: user._id }, { $inc: { balance: count }, $push: { operations: operation } }, { session }
                );
            } else {
                await users.insertOne({
                    ...user, balance: count, operations: [...user.operations, operation]
                }, { session });
            }
            return { added: true, text: 'Успешно', addedValue: count };
        };

        session.startTransaction();
        try {
            const result = await redeem();
            await session.commitTransaction();
            return result;
        } catch (error) {
            if (session.inTransaction()) await session.abortTransaction();
            throw error;
        }
    } finally {
        await session.endSession();
        await client.close();
    }
};

const addQrCode = async(value, from) => {

    userData = await new Promise((res, rej) => {
        client = new MongoClient(uri, { useNewUrlParser: true })
        client.connect(async err => {
            if(err) console.log(err);
            let balance = await setNewQrCodes(value, client, from);
            await client.close();
            res(balance);
        })
    });

    return userData;
}

async function setNewQrCodes(value, client, from){
    const qrCodesColection = client.db("mmfcoins").collection("qrcodes");
    let date = new Date(Date.now()).toString();
    let random = Math.random().toString();
    let hash = crypto.createHash('sha1').update(date + random).digest('hex');
    let fromUser = `${from.first_name} ${from.last_name} `

    let user = await qrCodesColection.insertOne({
        id: hash,
        time: date,
        value: value,
        activated: false,
        creatorFirstName: from.first_name,
        creatorLastName: from.last_name,
        creatorUserName: from.username
    })
    return user.ops[0];
}

module.exports.getBalance = getBalance;
module.exports.addToBalance = addToBalance;
module.exports.addQrCode = addQrCode;